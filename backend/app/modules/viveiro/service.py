from datetime import date

from backend.app.core.exceptions import NaoEncontrado, RegraViolada
from backend.app.core.permissoes import garantir_acesso_horta
from backend.app.core.privacidade import identificar_autor
from backend.app.modules.especies.models import Especie
from backend.app.modules.hortas.models import TIPO_VIVEIRO, Horta
from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_RESPONSAVEL, Usuario
from backend.app.modules.viveiro.models import (
    MOVIMENTACAO_DOACAO,
    MOVIMENTACAO_PLANTIO,
    LoteMudas,
    MovimentacaoMudas,
)
from backend.app.modules.viveiro.schemas import (
    DoacaoEntrada,
    LoteMudasEntrada,
    LoteMudasResposta,
    MovimentacaoResposta,
)
from sqlalchemy import select, update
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


# ---------- baixa de estoque (RF23, RF24, RNF11) ----------

def _saldo_insuficiente(lote: LoteMudas, quantidade: int) -> RegraViolada:
    return RegraViolada(
        f"Quantidade acima do estoque do lote. Saldo disponível: {lote.saldo}.",
        campo="quantidade",
        detalhes={"saldo": lote.saldo, "quantidade_informada": quantidade},
    )


def baixar_estoque(db: Session, lote: LoteMudas, quantidade: int) -> None:
    """Tira `quantidade` do saldo do lote, sem deixá-lo negativo (RNF11).

    A conta é feita pelo próprio banco, num único UPDATE que só vale se o saldo
    ainda cobrir a quantidade. Assim, dois pedidos ao mesmo tempo não conseguem
    passar do estoque. Não faz commit: quem chama decide quando gravar, e se
    algo falhar depois, a transação inteira é desfeita e o saldo anterior fica.
    """
    resultado = db.execute(
        update(LoteMudas)
        .where(LoteMudas.id == lote.id, LoteMudas.saldo >= quantidade)
        .values(saldo=LoteMudas.saldo - quantidade)
    )
    db.refresh(lote)
    if resultado.rowcount != 1:
        raise _saldo_insuficiente(lote, quantidade)


def _garantir_data_depois_da_producao(lote: LoteMudas, data: date) -> None:
    if data < lote.data_producao:
        raise RegraViolada(
            "A data não pode ser anterior à produção do lote "
            f"({lote.data_producao.isoformat()}).",
            campo="data",
        )


def registrar_doacao(
    db: Session, usuario: Usuario, lote_id: int, dados: DoacaoEntrada, hoje: date | None = None
) -> MovimentacaoMudas:
    lote = obter_lote(db, usuario, lote_id)
    data = dados.data or hoje or date.today()
    _garantir_data_depois_da_producao(lote, data)
    if dados.quantidade > lote.saldo:
        raise _saldo_insuficiente(lote, dados.quantidade)

    baixar_estoque(db, lote, dados.quantidade)
    movimentacao = MovimentacaoMudas(
        lote_mudas_id=lote.id,
        tipo_movimentacao=MOVIMENTACAO_DOACAO,
        quantidade=dados.quantidade,
        data=data,
        destinatario=dados.destinatario,
        usuario_id=usuario.id,
    )
    db.add(movimentacao)
    db.commit()
    db.refresh(movimentacao)
    return movimentacao


def validar_lote_para_plantio(
    db: Session, usuario: Usuario, lote_id: int, especie_id: int, data_plantio: date,
    quantidade: int,
) -> LoteMudas:
    """Confere tudo antes de gravar o plantio que vai usar mudas do lote."""
    lote = db.get(LoteMudas, lote_id)
    if lote is None:
        raise NaoEncontrado("Lote de mudas não encontrado.", campo="lote_mudas_id")
    garantir_acesso_horta(usuario, lote.horta)
    if lote.especie_id != especie_id:
        raise RegraViolada(
            f"O lote é de {lote.especie.nome_popular}, diferente da espécie do plantio.",
            campo="lote_mudas_id",
        )
    if data_plantio < lote.data_producao:
        raise RegraViolada(
            "O plantio não pode ser anterior à produção do lote "
            f"({lote.data_producao.isoformat()}).",
            campo="data_plantio",
        )
    if quantidade > lote.saldo:
        raise _saldo_insuficiente(lote, quantidade)
    return lote


def baixar_para_plantio(
    db: Session, usuario: Usuario, lote: LoteMudas, plantio_id: int, quantidade: int,
    data: date,
) -> MovimentacaoMudas:
    """Baixa o estoque e guarda a movimentação. Sem commit (ver `baixar_estoque`)."""
    baixar_estoque(db, lote, quantidade)
    movimentacao = MovimentacaoMudas(
        lote_mudas_id=lote.id,
        tipo_movimentacao=MOVIMENTACAO_PLANTIO,
        quantidade=quantidade,
        data=data,
        plantio_id=plantio_id,
        usuario_id=usuario.id,
    )
    db.add(movimentacao)
    return movimentacao


def historico_do_lote(db: Session, usuario: Usuario, lote_id: int) -> list[MovimentacaoResposta]:
    """Movimentações do lote, da mais recente para a mais antiga, com o saldo de cada momento."""
    lote = obter_lote(db, usuario, lote_id)
    movimentacoes = db.scalars(
        select(MovimentacaoMudas)
        .where(MovimentacaoMudas.lote_mudas_id == lote.id)
        .options(joinedload(MovimentacaoMudas.usuario))
        .order_by(MovimentacaoMudas.id)
    ).unique().all()

    saldo = lote.quantidade_produzida
    cronologico = []
    for m in movimentacoes:
        saldo -= m.quantidade
        autor_id, autor_nome = identificar_autor(
            usuario, m.usuario_id, m.usuario.nome if m.usuario else None
        )
        cronologico.append(MovimentacaoResposta(
            id=m.id,
            lote_mudas_id=m.lote_mudas_id,
            tipo=m.tipo_movimentacao,
            quantidade=m.quantidade,
            data=m.data,
            # nome de quem recebeu: dado pessoal, só para o autor da doação e administradores
            destinatario=m.destinatario if autor_id is not None else None,
            plantio_id=m.plantio_id,
            usuario_id=autor_id,
            usuario_nome=autor_nome,
            saldo_apos=saldo,
        ))
    return list(reversed(cronologico))
