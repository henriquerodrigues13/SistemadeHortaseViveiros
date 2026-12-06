from datetime import date

from backend.app.core.exceptions import NaoEncontrado, RegraViolada
from backend.app.core.permissoes import garantir_acesso_horta
from backend.app.modules.especies.models import Especie
from backend.app.modules.hortas.models import Horta
from backend.app.modules.hortas.service import calcular_ocupacao
from backend.app.modules.plantios.models import SITUACAO_EM_ANDAMENTO, Irrigacao, Plantio
from backend.app.modules.plantios.regras import (
    calcular_data_colheita,
    gerar_cronograma_irrigacao,
    status_irrigacao,
)
from backend.app.modules.plantios.schemas import IrrigacaoResposta, PlantioEntrada, PlantioResposta
from backend.app.modules.usuarios.models import Usuario
from sqlalchemy import select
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
