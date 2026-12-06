from datetime import date

from backend.app.core.exceptions import NaoEncontrado, RegraViolada
from backend.app.core.permissoes import garantir_acesso_horta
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
    IrrigacaoResposta,
    PlantioAtualizacao,
    PlantioEntrada,
    PlantioResposta,
)
from backend.app.modules.usuarios.models import Usuario
from sqlalchemy import func, select
from sqlalchemy.orm import Session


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


def _recalcular_irrigacoes(db: Session, plantio: Plantio, necessidade_agua: str) -> None:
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
        plantio.quantidade = nova_quantidade

    if nova_data is not None and nova_data != plantio.data_plantio:
        plantio.data_plantio = nova_data
        plantio.data_prevista_colheita = calcular_data_colheita(
            nova_data, plantio.especie.ciclo_dias
        )
        _recalcular_irrigacoes(db, plantio, plantio.especie.necessidade_agua)

    db.commit()
    db.refresh(plantio)
    return plantio


def remover_plantio(db: Session, usuario: Usuario, plantio_id: int) -> None:
    plantio = obter_plantio(db, usuario, plantio_id)
    if _tem_colheita(db, plantio):
        raise RegraViolada("Este plantio já tem colheita registrada e não pode ser removido.")
    for irrigacao in db.scalars(select(Irrigacao).where(Irrigacao.plantio_id == plantio.id)):
        db.delete(irrigacao)
    db.delete(plantio)
    db.commit()


def montar_resposta(db: Session, plantio: Plantio, hoje: date | None = None) -> PlantioResposta:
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
            IrrigacaoResposta(
                id=i.id,
                data_prevista=i.data_prevista,
                turno=i.turno,
                data_realizada=i.data_realizada,
                status=status_irrigacao(i.data_prevista, i.data_realizada, hoje),
            )
            for i in irrigacoes
        ],
    )
