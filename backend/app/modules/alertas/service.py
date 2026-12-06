from datetime import date, timedelta

from backend.app.core.exceptions import NaoEncontrado
from backend.app.core.permissoes import garantir_acesso_horta
from backend.app.modules.alertas.schemas import Alerta, AlertasResposta, ResumoAlertas
from backend.app.modules.hortas.models import Horta
from backend.app.modules.plantios.models import SITUACAO_COLHIDO, Irrigacao, Plantio
from backend.app.modules.plantios.regras import (
    JANELA_DO_ALERTA_DIAS,
    classificar_alerta,
)
from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_RESPONSAVEL, Usuario
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

ORDEM_DO_TIPO = {"irrigacao": 0, "colheita": 1}


def _restringir_ao_usuario(consulta, usuario: Usuario, horta_id: int | None):
    consulta = consulta.where(Horta.ativo.is_(True))
    if usuario.tipo_perfil == PERFIL_ADMIN:
        consulta = consulta.where(Horta.usuario_id == usuario.id)
    elif usuario.tipo_perfil == PERFIL_RESPONSAVEL:
        consulta = consulta.where(Horta.id == usuario.horta_id)
    if horta_id is not None:
        consulta = consulta.where(Horta.id == horta_id)
    return consulta


def listar_alertas(
    db: Session,
    usuario: Usuario,
    horta_id: int | None = None,
    hoje: date | None = None,
) -> AlertasResposta:
    """Irrigações e colheitas atrasadas ou a até 1 dia da data prevista.

    Ordem: atrasados primeiro (o mais antigo antes) e depois os de data mais
    próxima. Plantio já colhido e horta inativa não geram alerta.
    """
    hoje = hoje or date.today()
    limite = hoje + timedelta(days=JANELA_DO_ALERTA_DIAS)

    if horta_id is not None:
        horta = db.get(Horta, horta_id)
        if horta is None:
            raise NaoEncontrado("Horta não encontrada.", campo="horta_id")
        garantir_acesso_horta(usuario, horta)

    itens: list[tuple[tuple, Alerta]] = []

    def adicionar(tipo, plantio, data_prevista, turno=None, irrigacao_id=None):
        classe = classificar_alerta(data_prevista, hoje)
        if classe is None:
            return
        alerta = Alerta(
            tipo=tipo, urgencia=classe.urgencia, texto=classe.texto, dias=classe.dias,
            data_prevista=data_prevista, turno=turno,
            horta_id=plantio.horta_id, horta_nome=plantio.horta.nome,
            plantio_id=plantio.id, especie_id=plantio.especie_id,
            especie_nome=plantio.especie.nome_popular, irrigacao_id=irrigacao_id,
        )
        chave = (
            0 if classe.urgencia == "atrasado" else 1,
            data_prevista,
            ORDEM_DO_TIPO[tipo],
            turno or "",
            irrigacao_id or plantio.id,
        )
        itens.append((chave, alerta))

    irrigacoes = db.scalars(_restringir_ao_usuario(
        select(Irrigacao)
        .join(Plantio, Plantio.id == Irrigacao.plantio_id)
        .join(Horta, Horta.id == Plantio.horta_id)
        .where(Irrigacao.data_realizada.is_(None))
        .where(Plantio.situacao != SITUACAO_COLHIDO)
        .where(Irrigacao.data_prevista <= limite)
        .options(
            joinedload(Irrigacao.plantio).joinedload(Plantio.especie),
            joinedload(Irrigacao.plantio).joinedload(Plantio.horta),
        ),
        usuario, horta_id,
    )).unique().all()
    for irrigacao in irrigacoes:
        adicionar("irrigacao", irrigacao.plantio, irrigacao.data_prevista,
                  turno=irrigacao.turno, irrigacao_id=irrigacao.id)

    plantios = db.scalars(_restringir_ao_usuario(
        select(Plantio)
        .join(Horta, Horta.id == Plantio.horta_id)
        .where(Plantio.situacao != SITUACAO_COLHIDO)
        .where(Plantio.data_prevista_colheita <= limite)
        .options(joinedload(Plantio.especie), joinedload(Plantio.horta)),
        usuario, horta_id,
    )).unique().all()
    for plantio in plantios:
        adicionar("colheita", plantio, plantio.data_prevista_colheita)

    itens.sort(key=lambda par: par[0])
    alertas = [alerta for _, alerta in itens]
    resumo = ResumoAlertas(
        total=len(alertas),
        atrasados=sum(a.urgencia == "atrasado" for a in alertas),
        hoje=sum(a.urgencia == "hoje" for a in alertas),
        amanha=sum(a.urgencia == "amanha" for a in alertas),
    )
    return AlertasResposta(resumo=resumo, alertas=alertas)
