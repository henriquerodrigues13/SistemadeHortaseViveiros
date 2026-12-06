from datetime import date, datetime, timedelta

from backend.app.core.exceptions import AcessoNegado, RegraViolada
from backend.app.modules.auditoria.models import LogAuditoria
from backend.app.modules.auditoria.schemas import RegistroAuditoria
from backend.app.modules.hortas.models import Horta
from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_ROOT, Usuario
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

ENTIDADE_PLANTIO = "plantio"
ENTIDADE_IRRIGACAO = "irrigacao"
OPERACAO_CRIAR = "criar"
OPERACAO_ALTERAR = "alterar"
OPERACAO_REMOVER = "remover"


def registrar_auditoria(
    db: Session,
    usuario: Usuario,
    entidade: str,
    id_registro: int,
    operacao: str,
    horta_id: int | None,
    detalhes: str | None = None,
) -> None:
    """Grava um registro de auditoria na sessão, SEM commit.

    Quem chama faz o commit junto com a operação auditada: ou as duas coisas
    são gravadas, ou nenhuma. A data e a hora vêm do banco (UTC).
    """
    db.add(LogAuditoria(
        entidade_afetada=entidade,
        id_registro=id_registro,
        operacao=operacao,
        horta_id=horta_id,
        detalhes=detalhes,
        usuario_id=usuario.id,
    ))


def consultar_auditoria(
    db: Session,
    usuario: Usuario,
    horta_id: int | None = None,
    entidade: str | None = None,
    operacao: str | None = None,
    usuario_id: int | None = None,
    data_inicio: date | None = None,
    data_fim: date | None = None,
    limite: int = 100,
    deslocamento: int = 0,
) -> list[RegistroAuditoria]:
    """Registros da mais recente para a mais antiga.

    O Root vê tudo. O administrador vê só os registros das hortas dele.
    """
    if usuario.tipo_perfil not in (PERFIL_ADMIN, PERFIL_ROOT):
        raise AcessoNegado("Só administradores consultam a auditoria.")
    if data_inicio is not None and data_fim is not None and data_inicio > data_fim:
        raise RegraViolada(
            "A data inicial não pode ser depois da data final.", campo="data_inicio"
        )

    consulta = select(LogAuditoria).options(joinedload(LogAuditoria.usuario))

    if usuario.tipo_perfil == PERFIL_ADMIN:
        minhas_hortas = select(Horta.id).where(Horta.usuario_id == usuario.id)
        if horta_id is not None and horta_id not in set(db.scalars(minhas_hortas)):
            raise AcessoNegado("Você não tem acesso a esta horta.")
        consulta = consulta.where(LogAuditoria.horta_id.in_(minhas_hortas))

    if horta_id is not None:
        consulta = consulta.where(LogAuditoria.horta_id == horta_id)
    if entidade is not None:
        consulta = consulta.where(LogAuditoria.entidade_afetada == entidade)
    if operacao is not None:
        consulta = consulta.where(LogAuditoria.operacao == operacao)
    if usuario_id is not None:
        consulta = consulta.where(LogAuditoria.usuario_id == usuario_id)
    meia_noite = datetime.min.time()
    if data_inicio is not None:
        consulta = consulta.where(
            LogAuditoria.data_hora >= datetime.combine(data_inicio, meia_noite)
        )
    if data_fim is not None:
        # fim inclusivo: até o último instante do dia
        depois_do_fim = datetime.combine(data_fim + timedelta(days=1), meia_noite)
        consulta = consulta.where(LogAuditoria.data_hora < depois_do_fim)

    consulta = (
        consulta.order_by(LogAuditoria.data_hora.desc(), LogAuditoria.id.desc())
        .limit(limite)
        .offset(deslocamento)
    )
    return [
        RegistroAuditoria(
            id=r.id,
            entidade=r.entidade_afetada,
            id_registro=r.id_registro,
            operacao=r.operacao,
            data_hora=r.data_hora,
            usuario_id=r.usuario_id,
            usuario_nome=r.usuario.nome,
            horta_id=r.horta_id,
            detalhes=r.detalhes,
        )
        for r in db.scalars(consulta).unique().all()
    ]
