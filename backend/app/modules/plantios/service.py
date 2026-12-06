from datetime import date

from backend.app.core.exceptions import AcessoNegado, Conflito, NaoEncontrado, RegraViolada
from backend.app.core.permissoes import garantir_acesso_horta
from backend.app.core.privacidade import identificar_autor
from backend.app.modules.auditoria.service import (
    ENTIDADE_IRRIGACAO,
    ENTIDADE_PLANTIO,
    OPERACAO_ALTERAR,
    OPERACAO_CRIAR,
    OPERACAO_REMOVER,
    registrar_auditoria,
)
from backend.app.modules.colheitas.models import Colheita
from backend.app.modules.especies.models import Especie
from backend.app.modules.hortas.models import Horta
from backend.app.modules.hortas.service import calcular_ocupacao
from backend.app.modules.plantios.models import (
    SITUACAO_COLHIDO,
    SITUACAO_EM_ANDAMENTO,
    Irrigacao,
    Plantio,
)
from backend.app.modules.plantios.regras import (
    IrrigacaoExistente,
    calcular_data_colheita,
    gerar_cronograma_irrigacao,
    recalcular_irrigacoes,
    status_irrigacao,
)
from backend.app.modules.plantios.schemas import (
    HistoricoIrrigacao,
    IrrigacaoResposta,
    PlantioAtualizacao,
    PlantioEntrada,
    PlantioResposta,
)
from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_ROOT, Usuario
from backend.app.modules.viveiro import service as viveiro
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload


def registrar_plantio(db: Session, usuario: Usuario, dados: PlantioEntrada) -> Plantio:
    horta = db.get(Horta, dados.horta_id)
    if horta is None:
        raise NaoEncontrado("Horta não encontrada.", campo="horta_id")
    garantir_acesso_horta(usuario, horta)
    if not horta.ativo:
        raise RegraViolada("Esta horta está inativa e não pode receber plantios.", campo="horta_id")

    especie = db.get(Especie, dados.especie_id)
    if especie is None:
        raise NaoEncontrado("Espécie não encontrada.", campo="especie_id")
    if not especie.ativo:
        raise RegraViolada("Esta espécie está inativa e não pode ser plantada.", campo="especie_id")

    capacidade_livre = horta.capacidade_plantas - calcular_ocupacao(db, horta.id)
    if dados.quantidade > capacidade_livre:
        raise RegraViolada(
            f"Quantidade acima da capacidade livre da horta. "
            f"Capacidade disponível: {capacidade_livre}.",
            campo="quantidade",
            detalhes={
                "capacidade_livre": capacidade_livre,
                "quantidade_informada": dados.quantidade,
            },
        )

    lote = None
    if dados.lote_mudas_id is not None:
        lote = viveiro.validar_lote_para_plantio(
            db, usuario, dados.lote_mudas_id, especie.id, dados.data_plantio, dados.quantidade
        )

    data_colheita = calcular_data_colheita(dados.data_plantio, especie.ciclo_dias)
    plantio = Plantio(
        especie_id=especie.id,
        horta_id=horta.id,
        data_plantio=dados.data_plantio,
        quantidade=dados.quantidade,
        data_prevista_colheita=data_colheita,
        situacao=SITUACAO_EM_ANDAMENTO,
    )
    cronograma = gerar_cronograma_irrigacao(
        dados.data_plantio, data_colheita, especie.necessidade_agua
    )
    plantio.irrigacoes = [
        Irrigacao(data_prevista=item.data, turno=item.turno) for item in cronograma
    ]
    db.add(plantio)
    db.flush()  # gera o id do plantio para o registro de auditoria
    if lote is not None:
        viveiro.baixar_para_plantio(
            db, usuario, lote, plantio.id, plantio.quantidade, plantio.data_plantio
        )
    registrar_auditoria(
        db, usuario, ENTIDADE_PLANTIO, plantio.id, OPERACAO_CRIAR, horta.id,
        f"{especie.nome_popular}, quantidade {plantio.quantidade}, "
        f"plantio em {plantio.data_plantio.isoformat()}, "
        f"colheita prevista em {data_colheita.isoformat()}, "
        f"{len(plantio.irrigacoes)} irrigações previstas"
        + (f", mudas do lote {lote.id}" if lote is not None else ""),
    )
    db.commit()
    db.refresh(plantio)
    return plantio


def obter_plantio(db: Session, usuario: Usuario, plantio_id: int) -> Plantio:
    plantio = db.get(Plantio, plantio_id)
    if plantio is None:
        raise NaoEncontrado("Plantio não encontrado.")
    garantir_acesso_horta(usuario, plantio.horta)
    return plantio


def _tem_colheita(db: Session, plantio: Plantio) -> bool:
    total = db.scalar(
        select(func.count()).select_from(Colheita).where(Colheita.plantio_id == plantio.id)
    )
    return total > 0


def _capacidade_livre_sem(db: Session, horta: Horta, plantio: Plantio) -> int:
    """Capacidade livre da horta, sem contar o próprio plantio (que está sendo alterado)."""
    ocupacao = calcular_ocupacao(db, horta.id)
    if plantio.situacao != SITUACAO_COLHIDO:
        ocupacao -= plantio.quantidade
    return horta.capacidade_plantas - ocupacao


def _recalcular_irrigacoes(
    db: Session, plantio: Plantio, necessidade_agua: str
) -> tuple[int, int]:
    gravadas = {i.id: i for i in db.scalars(
        select(Irrigacao).where(Irrigacao.plantio_id == plantio.id)
    )}
    plano = recalcular_irrigacoes(
        [IrrigacaoExistente(i.id, i.data_prevista, i.data_realizada, i.turno)
         for i in gravadas.values()],
        plantio.data_plantio,
        plantio.data_prevista_colheita,
        necessidade_agua,
    )
    for item in plano.remover:
        db.delete(gravadas[item.id])
    db.flush()  # apaga antes de inserir, por causa da unicidade de data e turno
    for nova in plano.criar:
        db.add(Irrigacao(plantio_id=plantio.id, data_prevista=nova.data, turno=nova.turno))
    return len(plano.remover), len(plano.criar)


def atualizar_plantio(
    db: Session, usuario: Usuario, plantio_id: int, dados: PlantioAtualizacao
) -> Plantio:
    plantio = obter_plantio(db, usuario, plantio_id)
    campos = dados.model_dump(exclude_none=True)

    nova_data = campos.get("data_plantio")
    if nova_data is not None and nova_data != plantio.data_plantio and _tem_colheita(db, plantio):
        raise RegraViolada(
            "Este plantio já tem colheita registrada e não pode ter a data alterada.",
            campo="data_plantio",
        )

    mudancas: list[str] = []
    nova_quantidade = campos.get("quantidade")
    if nova_quantidade is not None and nova_quantidade != plantio.quantidade:
        livre = _capacidade_livre_sem(db, plantio.horta, plantio)
        if nova_quantidade > livre:
            raise RegraViolada(
                f"Quantidade acima da capacidade livre da horta. "
                f"Capacidade disponível: {livre}.",
                campo="quantidade",
                detalhes={"capacidade_livre": livre, "quantidade_informada": nova_quantidade},
            )
        mudancas.append(f"quantidade: {plantio.quantidade} → {nova_quantidade}")
        plantio.quantidade = nova_quantidade

    if nova_data is not None and nova_data != plantio.data_plantio:
        mudancas.append(
            f"data do plantio: {plantio.data_plantio.isoformat()} → {nova_data.isoformat()}"
        )
        plantio.data_plantio = nova_data
        plantio.data_prevista_colheita = calcular_data_colheita(
            nova_data, plantio.especie.ciclo_dias
        )
        mudancas.append(f"colheita prevista: {plantio.data_prevista_colheita.isoformat()}")
        removidas, criadas = _recalcular_irrigacoes(
            db, plantio, plantio.especie.necessidade_agua
        )
        mudancas.append(f"irrigações: {removidas} removidas, {criadas} criadas")

    if mudancas:
        registrar_auditoria(
            db, usuario, ENTIDADE_PLANTIO, plantio.id, OPERACAO_ALTERAR,
            plantio.horta_id, "; ".join(mudancas),
        )
    db.commit()
    db.refresh(plantio)
    return plantio


def remover_plantio(db: Session, usuario: Usuario, plantio_id: int) -> None:
    plantio = obter_plantio(db, usuario, plantio_id)
    if _tem_colheita(db, plantio):
        raise RegraViolada("Este plantio já tem colheita registrada e não pode ser removido.")
    irrigacoes = db.scalars(select(Irrigacao).where(Irrigacao.plantio_id == plantio.id)).all()
    registrar_auditoria(
        db, usuario, ENTIDADE_PLANTIO, plantio.id, OPERACAO_REMOVER, plantio.horta_id,
        f"{plantio.especie.nome_popular}, quantidade {plantio.quantidade}, "
        f"plantio em {plantio.data_plantio.isoformat()}, "
        f"{len(irrigacoes)} irrigações removidas junto",
    )
    for irrigacao in irrigacoes:
        db.delete(irrigacao)
    db.delete(plantio)
    db.commit()


def montar_irrigacao(
    irrigacao: Irrigacao, visualizador: Usuario, hoje: date | None = None
) -> IrrigacaoResposta:
    hoje = hoje or date.today()
    autor_id, autor_nome = identificar_autor(
        visualizador, irrigacao.usuario_id,
        irrigacao.usuario.nome if irrigacao.usuario else None,
    )
    return IrrigacaoResposta(
        id=irrigacao.id,
        data_prevista=irrigacao.data_prevista,
        turno=irrigacao.turno,
        data_realizada=irrigacao.data_realizada,
        usuario_id=autor_id,
        usuario_nome=autor_nome,
        status=status_irrigacao(irrigacao.data_prevista, irrigacao.data_realizada, hoje),
    )


def _obter_irrigacao(db: Session, usuario: Usuario, irrigacao_id: int) -> Irrigacao:
    irrigacao = db.get(Irrigacao, irrigacao_id)
    if irrigacao is None:
        raise NaoEncontrado("Irrigação não encontrada.")
    garantir_acesso_horta(usuario, irrigacao.plantio.horta)
    return irrigacao


def registrar_irrigacao(
    db: Session,
    usuario: Usuario,
    irrigacao_id: int,
    data_realizada: date | None = None,
    hoje: date | None = None,
) -> Irrigacao:
    hoje = hoje or date.today()
    irrigacao = _obter_irrigacao(db, usuario, irrigacao_id)
    data = data_realizada or hoje

    if irrigacao.data_realizada is not None:
        raise Conflito("Esta irrigação já foi registrada.", campo="data_realizada")
    if data > hoje:
        raise RegraViolada("A data da irrigação não pode ser futura.", campo="data_realizada")
    if data < irrigacao.plantio.data_plantio:
        raise RegraViolada(
            "A data da irrigação não pode ser anterior à data do plantio "
            f"({irrigacao.plantio.data_plantio.isoformat()}).",
            campo="data_realizada",
        )

    irrigacao.data_realizada = data
    irrigacao.usuario_id = usuario.id
    registrar_auditoria(
        db, usuario, ENTIDADE_IRRIGACAO, irrigacao.id, OPERACAO_ALTERAR,
        irrigacao.plantio.horta_id,
        f"irrigação de {irrigacao.data_prevista.isoformat()} ({irrigacao.turno}) "
        f"registrada como realizada em {data.isoformat()}",
    )
    db.commit()
    db.refresh(irrigacao)
    return irrigacao


def desfazer_irrigacao(db: Session, usuario: Usuario, irrigacao_id: int) -> Irrigacao:
    irrigacao = _obter_irrigacao(db, usuario, irrigacao_id)
    if irrigacao.data_realizada is None:
        raise RegraViolada("Esta irrigação não está registrada.")

    # Quem registrou pode desfazer; o administrador da horta e o Root também.
    foi_quem_registrou = irrigacao.usuario_id == usuario.id
    if not foi_quem_registrou and usuario.tipo_perfil not in (PERFIL_ADMIN, PERFIL_ROOT):
        raise AcessoNegado("Só quem registrou a irrigação ou um administrador pode desfazê-la.")

    registrar_auditoria(
        db, usuario, ENTIDADE_IRRIGACAO, irrigacao.id, OPERACAO_ALTERAR,
        irrigacao.plantio.horta_id,
        f"registro desfeito: irrigação de {irrigacao.data_prevista.isoformat()} "
        f"({irrigacao.turno}) que constava realizada em {irrigacao.data_realizada.isoformat()}",
    )
    irrigacao.data_realizada = None
    irrigacao.usuario_id = None
    db.commit()
    db.refresh(irrigacao)
    return irrigacao


def historico_irrigacoes(
    db: Session,
    usuario: Usuario,
    horta_id: int,
    data_inicio: date | None = None,
    data_fim: date | None = None,
) -> list[HistoricoIrrigacao]:
    """Irrigações realizadas na horta, da mais recente para a mais antiga.

    O período filtra pela data em que a irrigação foi realizada, com os dois
    extremos incluídos. Sem período, devolve todo o histórico.
    """
    horta = db.get(Horta, horta_id)
    if horta is None:
        raise NaoEncontrado("Horta não encontrada.")
    garantir_acesso_horta(usuario, horta)
    if data_inicio is not None and data_fim is not None and data_inicio > data_fim:
        raise RegraViolada(
            "A data inicial não pode ser depois da data final.", campo="data_inicio"
        )

    consulta = (
        select(Irrigacao)
        .join(Plantio, Plantio.id == Irrigacao.plantio_id)
        .where(Plantio.horta_id == horta.id)
        .where(Irrigacao.data_realizada.is_not(None))
        .options(
            joinedload(Irrigacao.usuario),
            joinedload(Irrigacao.plantio).joinedload(Plantio.especie),
        )
        .order_by(Irrigacao.data_realizada.desc(), Irrigacao.id.desc())
    )
    if data_inicio is not None:
        consulta = consulta.where(Irrigacao.data_realizada >= data_inicio)
    if data_fim is not None:
        consulta = consulta.where(Irrigacao.data_realizada <= data_fim)

    historico = []
    for i in db.scalars(consulta).unique().all():
        autor_id, autor_nome = identificar_autor(
            usuario, i.usuario_id, i.usuario.nome if i.usuario else None
        )
        historico.append(HistoricoIrrigacao(
            irrigacao_id=i.id,
            plantio_id=i.plantio_id,
            especie_id=i.plantio.especie_id,
            especie_nome=i.plantio.especie.nome_popular,
            data_prevista=i.data_prevista,
            turno=i.turno,
            data_realizada=i.data_realizada,
            usuario_id=autor_id,
            usuario_nome=autor_nome,
        ))
    return historico


def montar_resposta(
    db: Session, plantio: Plantio, visualizador: Usuario, hoje: date | None = None
) -> PlantioResposta:
    hoje = hoje or date.today()
    irrigacoes = db.scalars(
        select(Irrigacao)
        .where(Irrigacao.plantio_id == plantio.id)
        .order_by(Irrigacao.data_prevista, Irrigacao.turno)
    ).all()
    return PlantioResposta(
        id=plantio.id,
        especie_id=plantio.especie_id,
        horta_id=plantio.horta_id,
        data_plantio=plantio.data_plantio,
        quantidade=plantio.quantidade,
        data_prevista_colheita=plantio.data_prevista_colheita,
        situacao=plantio.situacao,
        irrigacoes=[
            montar_irrigacao(i, visualizador, hoje)
            for i in irrigacoes
        ],
    )
