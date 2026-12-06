"""Resumo diário por e-mail (RF21) e reenvio em caso de falha (RNF09).

`executar_resumo_diario` é a função que o agendador chama (por exemplo, a cada
poucos minutos). Ela só envia depois da hora configurada, só para hortas com a
notificação ligada e no máximo uma vez por dia por horta.

Se o envio falhar, uma nova tentativa só acontece depois do intervalo
configurado (EMAIL_REENVIO_INTERVALO_MIN, 15 min) e até o máximo de tentativas
(EMAIL_REENVIO_MAX_TENTATIVAS, 3, contando a primeira). A última falha fica
registrada com o erro e nenhuma outra tentativa é feita naquele dia.
"""
import logging
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta

from backend.app.core.config import get_settings
from backend.app.modules.alertas.schemas import Alerta
from backend.app.modules.alertas.service import listar_alertas
from backend.app.modules.hortas.models import Horta
from backend.app.modules.notificacoes import email as envio
from backend.app.modules.notificacoes.models import EnvioEmail
from backend.app.modules.notificacoes.resumo import montar_resumo_diario
from backend.app.modules.usuarios.models import PERFIL_RESPONSAVEL, Usuario
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

logger = logging.getLogger(__name__)

# Status gravados em EnvioEmail
STATUS_ENVIADO = "enviado"
STATUS_FALHOU = "falhou"  # falhou, mas ainda haverá nova tentativa
STATUS_FALHA_DEFINITIVA = "falha_definitiva"  # última tentativa: acabaram as tentativas
STATUS_DE_FALHA = (STATUS_FALHOU, STATUS_FALHA_DEFINITIVA)
TAMANHO_MAXIMO_DO_ERRO = 1000

# Resultado de cada horta numa execução
ENVIADO = "enviado"
FALHOU = "falhou"
JA_ENVIADO = "ja_enviado"
SEM_PENDENCIAS = "sem_pendencias"
SEM_DESTINATARIO = "sem_destinatario"
LIMITE_DE_TENTATIVAS = "limite_de_tentativas"
AGUARDANDO_REENVIO = "aguardando_reenvio"


@dataclass
class ResultadoResumo:
    horta_id: int
    horta_nome: str
    status: str
    destinatarios: list[str] = field(default_factory=list)
    tarefas_do_dia: int = 0
    atrasados: int = 0
    tentativas: int = 0
    erro: str | None = None
    proxima_tentativa: datetime | None = None


def hora_configurada() -> time:
    return datetime.strptime(get_settings().email_resumo_hora, "%H:%M").time()


def chegou_a_hora(agora: datetime, hora: time | None = None) -> bool:
    """Verdadeiro a partir da hora configurada (inclusive) até o fim do dia."""
    return agora.time() >= (hora or hora_configurada())


def hortas_para_notificar(db: Session) -> list[Horta]:
    """Hortas ativas com a notificação por e-mail ligada."""
    return list(db.scalars(
        select(Horta)
        .where(Horta.ativo.is_(True), Horta.notificacao_email.is_(True))
        .options(joinedload(Horta.administrador))
        .order_by(Horta.id)
    ).unique().all())


def obter_destinatarios(db: Session, horta: Horta) -> list[str]:
    """E-mails dos responsáveis ativos da horta.

    Se a horta ainda não tem responsável, o resumo vai para o administrador dela.
    """
    responsaveis = db.scalars(
        select(Usuario.email)
        .where(Usuario.horta_id == horta.id, Usuario.tipo_perfil == PERFIL_RESPONSAVEL,
               Usuario.ativo.is_(True))
        .order_by(Usuario.id)
    ).all()
    if responsaveis:
        return list(responsaveis)
    if horta.administrador is not None and horta.administrador.ativo:
        return [horta.administrador.email]
    return []


def coletar_pendencias(
    db: Session, horta: Horta, hoje: date
) -> tuple[list[Alerta], list[Alerta]]:
    """(tarefas de hoje, atrasados) da horta, reaproveitando os alertas do painel."""
    resposta = listar_alertas(db, horta.administrador, horta_id=horta.id, hoje=hoje)
    tarefas = [a for a in resposta.alertas if a.urgencia == "hoje"]
    atrasados = [a for a in resposta.alertas if a.urgencia == "atrasado"]
    return tarefas, atrasados


def _envios_do_dia(db: Session, horta_id: int, dia: date, status: tuple[str, ...]):
    inicio = datetime.combine(dia, time.min)
    return (
        select(EnvioEmail)
        .where(
            EnvioEmail.horta_id == horta_id,
            EnvioEmail.status.in_(status),
            EnvioEmail.data_hora >= inicio,
            EnvioEmail.data_hora < inicio + timedelta(days=1),
        )
    )


def _contar_envios(db: Session, horta_id: int, dia: date, status: tuple[str, ...]) -> int:
    consulta = _envios_do_dia(db, horta_id, dia, status).subquery()
    return db.scalar(select(func.count()).select_from(consulta))


def _ultima_falha(db: Session, horta_id: int, dia: date) -> EnvioEmail | None:
    return db.scalars(
        _envios_do_dia(db, horta_id, dia, STATUS_DE_FALHA)
        .order_by(EnvioEmail.data_hora.desc(), EnvioEmail.id.desc())
        .limit(1)
    ).first()


def ja_enviado_hoje(db: Session, horta_id: int, dia: date) -> bool:
    return _contar_envios(db, horta_id, dia, (STATUS_ENVIADO,)) > 0


def _registrar_envio(db: Session, horta_id: int, agora: datetime, status: str,
                     tentativas: int, erro: str | None = None) -> None:
    db.add(EnvioEmail(horta_id=horta_id, data_hora=agora, status=status,
                      numero_tentativas=tentativas, erro=erro))
    db.commit()


def descrever_erro(erro: Exception) -> str:
    """Texto do erro como é gravado: 'TipoDoErro: mensagem'."""
    texto = f"{type(erro).__name__}: {erro}".strip()
    return texto[:TAMANHO_MAXIMO_DO_ERRO]


def enviar_resumo_da_horta(db: Session, horta: Horta, agora: datetime) -> ResultadoResumo:
    hoje = agora.date()
    resultado = ResultadoResumo(horta_id=horta.id, horta_nome=horta.nome, status="")

    if ja_enviado_hoje(db, horta.id, hoje):
        resultado.status = JA_ENVIADO
        return resultado

    configuracao = get_settings()
    falhas = _contar_envios(db, horta.id, hoje, STATUS_DE_FALHA)
    resultado.tentativas = falhas
    if falhas >= configuracao.email_reenvio_max_tentativas:
        resultado.status = LIMITE_DE_TENTATIVAS
        return resultado
    if falhas > 0:
        ultima = _ultima_falha(db, horta.id, hoje)
        liberada_em = ultima.data_hora + timedelta(minutes=configuracao.email_reenvio_intervalo_min)
        if agora < liberada_em:
            resultado.status = AGUARDANDO_REENVIO
            resultado.proxima_tentativa = liberada_em
            return resultado

    tarefas, atrasados = coletar_pendencias(db, horta, hoje)
    resultado.tarefas_do_dia, resultado.atrasados = len(tarefas), len(atrasados)
    if not tarefas and not atrasados:
        resultado.status = SEM_PENDENCIAS
        return resultado

    resultado.destinatarios = obter_destinatarios(db, horta)
    if not resultado.destinatarios:
        resultado.status = SEM_DESTINATARIO
        return resultado

    assunto, corpo = montar_resumo_diario(horta.nome, hoje, tarefas, atrasados)
    tentativa = falhas + 1
    resultado.tentativas = tentativa
    try:
        envio.enviar_email(resultado.destinatarios, assunto, corpo)
    except NotImplementedError:
        raise  # modo de envio ainda não existe: não é uma falha de entrega
    except Exception as erro:
        resultado.erro = descrever_erro(erro)
        definitiva = tentativa >= configuracao.email_reenvio_max_tentativas
        _registrar_envio(
            db, horta.id, agora,
            STATUS_FALHA_DEFINITIVA if definitiva else STATUS_FALHOU,
            tentativa, resultado.erro,
        )
        if definitiva:
            resultado.status = STATUS_FALHA_DEFINITIVA
            logger.error("Resumo diário da horta %s não enviado após %s tentativas: %s",
                         horta.nome, tentativa, resultado.erro)
        else:
            resultado.status = FALHOU
            resultado.proxima_tentativa = agora + timedelta(
                minutes=configuracao.email_reenvio_intervalo_min)
            logger.warning("Falha ao enviar o resumo da horta %s (tentativa %s de %s): %s",
                           horta.nome, tentativa, configuracao.email_reenvio_max_tentativas,
                           resultado.erro)
        return resultado

    _registrar_envio(db, horta.id, agora, STATUS_ENVIADO, tentativa)
    resultado.status = ENVIADO
    return resultado


def executar_resumo_diario(
    db: Session,
    agora: datetime | None = None,
    hora: time | None = None,
    forcar: bool = False,
) -> list[ResultadoResumo]:
    """Envia o resumo de cada horta elegível. Antes da hora configurada não faz nada
    (a menos que `forcar` seja verdadeiro, útil para testar à mão)."""
    agora = agora or datetime.now()
    if not forcar and not chegou_a_hora(agora, hora):
        return []
    return [enviar_resumo_da_horta(db, horta, agora) for horta in hortas_para_notificar(db)]
