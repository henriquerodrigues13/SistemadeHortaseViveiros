from backend.app.core.exceptions import NaoEncontrado, RegraViolada
from backend.app.core.permissoes import garantir_acesso_horta
from backend.app.modules.especies.models import Especie
from backend.app.modules.hortas.models import TIPO_VIVEIRO, Horta
from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_RESPONSAVEL, Usuario
from backend.app.modules.viveiro.models import LoteMudas
from backend.app.modules.viveiro.schemas import LoteMudasEntrada, LoteMudasResposta
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload


def cadastrar_lote(db: Session, usuario: Usuario, dados: LoteMudasEntrada) -> LoteMudas:
    horta = db.get(Horta, dados.horta_id)
    if horta is None:
        raise NaoEncontrado("Horta não encontrada.", campo="horta_id")
    garantir_acesso_horta(usuario, horta)
    if horta.tipo != TIPO_VIVEIRO:
        raise RegraViolada(
            "Lotes de mudas só podem ser cadastrados em hortas do tipo viveiro.",
            campo="horta_id",
        )
    if not horta.ativo:
        raise RegraViolada("Este viveiro está inativo e não pode receber lotes.",
                           campo="horta_id")

    especie = db.get(Especie, dados.especie_id)
    if especie is None:
        raise NaoEncontrado("Espécie não encontrada.", campo="especie_id")
    if not especie.ativo:
        raise RegraViolada("Esta espécie está inativa e não pode receber novos lotes.",
                           campo="especie_id")

    lote = LoteMudas(
        horta_id=horta.id,
        especie_id=especie.id,
        quantidade_produzida=dados.quantidade,
        saldo=dados.quantidade,  # o lote começa com todas as mudas disponíveis
        data_producao=dados.data_producao,
    )
    db.add(lote)
    db.commit()
    db.refresh(lote)
    return lote


def obter_lote(db: Session, usuario: Usuario, lote_id: int) -> LoteMudas:
    lote = db.get(LoteMudas, lote_id)
    if lote is None:
        raise NaoEncontrado("Lote de mudas não encontrado.")
    garantir_acesso_horta(usuario, lote.horta)
    return lote


def listar_lotes(
    db: Session,
    usuario: Usuario,
    horta_id: int | None = None,
    especie_id: int | None = None,
) -> list[LoteMudas]:
    """Lotes que o usuário pode ver, do mais recente para o mais antigo."""
    if horta_id is not None:
        horta = db.get(Horta, horta_id)
        if horta is None:
            raise NaoEncontrado("Horta não encontrada.", campo="horta_id")
        garantir_acesso_horta(usuario, horta)

    consulta = (
        select(LoteMudas)
        .join(Horta, Horta.id == LoteMudas.horta_id)
        .options(joinedload(LoteMudas.horta), joinedload(LoteMudas.especie))
        .order_by(LoteMudas.data_producao.desc(), LoteMudas.id.desc())
    )
    if usuario.tipo_perfil == PERFIL_ADMIN:
        consulta = consulta.where(Horta.usuario_id == usuario.id)
    elif usuario.tipo_perfil == PERFIL_RESPONSAVEL:
        consulta = consulta.where(Horta.id == usuario.horta_id)
    if horta_id is not None:
        consulta = consulta.where(LoteMudas.horta_id == horta_id)
    if especie_id is not None:
        consulta = consulta.where(LoteMudas.especie_id == especie_id)
    return list(db.scalars(consulta).unique().all())


def montar_resposta(lote: LoteMudas) -> LoteMudasResposta:
    return LoteMudasResposta(
        id=lote.id,
        horta_id=lote.horta_id,
        horta_nome=lote.horta.nome,
        especie_id=lote.especie_id,
        especie_nome=lote.especie.nome_popular,
        quantidade_produzida=lote.quantidade_produzida,
        saldo=lote.saldo,
        data_producao=lote.data_producao,
    )
