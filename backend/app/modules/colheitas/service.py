from datetime import date

from backend.app.core.exceptions import NaoEncontrado, RegraViolada
from backend.app.core.permissoes import garantir_acesso_horta
from backend.app.core.privacidade import identificar_autor
from backend.app.modules.auditoria.service import (
    ENTIDADE_PLANTIO,
    OPERACAO_ALTERAR,
    registrar_auditoria,
)
from backend.app.modules.colheitas.models import Colheita
from backend.app.modules.colheitas.schemas import (
    ColheitaEntrada,
    ColheitaResposta,
    ResumoProducao,
)
from backend.app.modules.especies.models import Especie
from backend.app.modules.hortas.models import Horta
from backend.app.modules.plantios.models import (
    SITUACAO_COLHIDO,
    SITUACAO_COLHIDO_PARCIALMENTE,
    Plantio,
)
from backend.app.modules.usuarios.models import (
    PERFIL_ADMIN,
    PERFIL_RESPONSAVEL,
    Usuario,
)
from sqlalchemy import func, select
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


def montar_resposta(colheita: Colheita, visualizador: Usuario) -> ColheitaResposta:
    autor_id, autor_nome = identificar_autor(
        visualizador, colheita.usuario_id, colheita.usuario.nome
    )
    return ColheitaResposta(
        id=colheita.id,
        plantio_id=colheita.plantio_id,
        quantidade=float(colheita.quantidade),
        unidade=colheita.unidade,
        data=colheita.data,
        destino=colheita.destino,
        usuario_id=autor_id,
        usuario_nome=autor_nome,
        situacao_plantio=colheita.plantio.situacao,
    )


def resumo_producao(
    db: Session,
    usuario: Usuario,
    data_inicio: date | None = None,
    data_fim: date | None = None,
    horta_id: int | None = None,
) -> list[ResumoProducao]:
    """Total colhido por espécie e unidade (sem converter entre unidades).

    Só entram as colheitas que o usuário pode ver: o Root vê todas, o
    administrador as das hortas dele e o responsável as da horta dele.
    O período filtra pela data da colheita, com os dois extremos incluídos.
    """
    if data_inicio is not None and data_fim is not None and data_inicio > data_fim:
        raise RegraViolada(
            "A data inicial não pode ser depois da data final.", campo="data_inicio"
        )
    if horta_id is not None:
        horta = db.get(Horta, horta_id)
        if horta is None:
            raise NaoEncontrado("Horta não encontrada.", campo="horta_id")
        garantir_acesso_horta(usuario, horta)

    consulta = (
        select(
            Especie.id,
            Especie.nome_popular,
            Colheita.unidade,
            func.sum(Colheita.quantidade),
            func.count(Colheita.id),
        )
        .join(Plantio, Plantio.id == Colheita.plantio_id)
        .join(Especie, Especie.id == Plantio.especie_id)
        .join(Horta, Horta.id == Plantio.horta_id)
        .group_by(Especie.id, Especie.nome_popular, Colheita.unidade)
        .order_by(func.lower(Especie.nome_popular), Colheita.unidade)
    )
    if usuario.tipo_perfil == PERFIL_ADMIN:
        consulta = consulta.where(Horta.usuario_id == usuario.id)
    elif usuario.tipo_perfil == PERFIL_RESPONSAVEL:
        consulta = consulta.where(Horta.id == usuario.horta_id)
    if horta_id is not None:
        consulta = consulta.where(Horta.id == horta_id)
    if data_inicio is not None:
        consulta = consulta.where(Colheita.data >= data_inicio)
    if data_fim is not None:
        consulta = consulta.where(Colheita.data <= data_fim)

    return [
        ResumoProducao(
            especie_id=especie_id,
            especie_nome=nome,
            unidade=unidade,
            total_colhido=round(float(total), 2),
            quantidade_colheitas=quantidade,
        )
        for especie_id, nome, unidade, total, quantidade in db.execute(consulta)
    ]
