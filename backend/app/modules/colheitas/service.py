from backend.app.core.exceptions import NaoEncontrado, RegraViolada
from backend.app.core.permissoes import garantir_acesso_horta
from backend.app.modules.auditoria.service import (
    ENTIDADE_PLANTIO,
    OPERACAO_ALTERAR,
    registrar_auditoria,
)
from backend.app.modules.colheitas.models import Colheita
from backend.app.modules.colheitas.schemas import ColheitaEntrada, ColheitaResposta
from backend.app.modules.plantios.models import (
    SITUACAO_COLHIDO,
    SITUACAO_COLHIDO_PARCIALMENTE,
    Plantio,
)
from backend.app.modules.usuarios.models import Usuario
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload


def _obter_plantio(db: Session, usuario: Usuario, plantio_id: int, campo: str | None) -> Plantio:
    plantio = db.get(Plantio, plantio_id)
    if plantio is None:
        raise NaoEncontrado("Plantio não encontrado.", campo=campo)
    garantir_acesso_horta(usuario, plantio.horta)
    return plantio


def registrar_colheita(db: Session, usuario: Usuario, dados: ColheitaEntrada) -> Colheita:
    plantio = _obter_plantio(db, usuario, dados.plantio_id, "plantio_id")

    if plantio.situacao == SITUACAO_COLHIDO:
        raise RegraViolada(
            "Este plantio já está colhido e não aceita novas colheitas.", campo="plantio_id"
        )
    if dados.data < plantio.data_plantio:
        raise RegraViolada(
            "A data da colheita não pode ser anterior à data do plantio "
            f"({plantio.data_plantio.isoformat()}).",
            campo="data",
        )

    colheita = Colheita(
        plantio_id=plantio.id,
        quantidade=dados.quantidade,
        unidade=dados.unidade,
        data=dados.data,
        destino=dados.destino,
        usuario_id=usuario.id,
    )
    db.add(colheita)

    situacao_antiga = plantio.situacao
    plantio.situacao = SITUACAO_COLHIDO if dados.encerra_plantio else SITUACAO_COLHIDO_PARCIALMENTE
    db.flush()  # gera o id da colheita
    registrar_auditoria(
        db, usuario, ENTIDADE_PLANTIO, plantio.id, OPERACAO_ALTERAR, plantio.horta_id,
        f"colheita {colheita.id} registrada ({dados.quantidade} {dados.unidade}, "
        f"{dados.destino}, em {dados.data.isoformat()}); "
        f"situação: {situacao_antiga} → {plantio.situacao}",
    )
    db.commit()
    db.refresh(colheita)
    return colheita


def listar_colheitas(db: Session, usuario: Usuario, plantio_id: int) -> list[Colheita]:
    plantio = _obter_plantio(db, usuario, plantio_id, None)
    return list(db.scalars(
        select(Colheita)
        .where(Colheita.plantio_id == plantio.id)
        .options(joinedload(Colheita.usuario), joinedload(Colheita.plantio))
        .order_by(Colheita.data, Colheita.id)
    ).unique().all())


def montar_resposta(colheita: Colheita) -> ColheitaResposta:
    return ColheitaResposta(
        id=colheita.id,
        plantio_id=colheita.plantio_id,
        quantidade=float(colheita.quantidade),
        unidade=colheita.unidade,
        data=colheita.data,
        destino=colheita.destino,
        usuario_id=colheita.usuario_id,
        usuario_nome=colheita.usuario.nome,
        situacao_plantio=colheita.plantio.situacao,
    )
