from datetime import date

from backend.app.core.exceptions import NaoEncontrado, RegraViolada
from backend.app.core.permissoes import garantir_acesso_horta
from backend.app.core.privacidade import identificar_autor
from backend.app.modules.hortas.models import Horta
from backend.app.modules.plantios.models import SITUACAO_COLHIDO, Irrigacao, Plantio
from backend.app.modules.plantios.regras import status_irrigacao
from backend.app.modules.plantios.schemas import (
    CronogramaResposta,
    EventoCronograma,
    ResumoCronograma,
)
from backend.app.modules.usuarios.models import Usuario
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

# Quando várias coisas caem no mesmo dia: plantio, depois regas, depois colheita.
ORDEM_DO_TIPO = {"plantio": 0, "irrigacao": 1, "colheita_prevista": 2}


def cronograma_da_horta(
    db: Session,
    usuario: Usuario,
    horta_id: int,
    data_inicio: date,
    data_fim: date,
    hoje: date | None = None,
) -> CronogramaResposta:
    """Plantios, irrigações e colheitas previstas da horta dentro do período.

    O período inclui os dois extremos. Plantio já colhido não mostra mais as
    irrigações que ficaram sem registro (não estão "atrasadas": o ciclo acabou).
    """
    hoje = hoje or date.today()
    horta = db.get(Horta, horta_id)
    if horta is None:
        raise NaoEncontrado("Horta não encontrada.")
    garantir_acesso_horta(usuario, horta)
    if data_inicio > data_fim:
        raise RegraViolada(
            "A data inicial não pode ser depois da data final.", campo="data_inicio"
        )

    eventos: list[tuple[EventoCronograma, int]] = []  # (evento, id para desempate)

    def base(plantio: Plantio, tipo: str, data: date) -> dict:
        return dict(
            tipo=tipo, data=data, plantio_id=plantio.id, especie_id=plantio.especie_id,
            especie_nome=plantio.especie.nome_popular, quantidade=plantio.quantidade,
        )

    plantios = db.scalars(
        select(Plantio)
        .where(Plantio.horta_id == horta.id)
        .options(joinedload(Plantio.especie))
    ).unique().all()
    for plantio in plantios:
        if data_inicio <= plantio.data_plantio <= data_fim:
            eventos.append((EventoCronograma(**base(plantio, "plantio", plantio.data_plantio)),
                            plantio.id))
        colhido = plantio.situacao == SITUACAO_COLHIDO
        if not colhido and data_inicio <= plantio.data_prevista_colheita <= data_fim:
            eventos.append((
                EventoCronograma(**base(plantio, "colheita_prevista",
                                        plantio.data_prevista_colheita)),
                plantio.id,
            ))

    irrigacoes = db.scalars(
        select(Irrigacao)
        .join(Plantio, Plantio.id == Irrigacao.plantio_id)
        .where(Plantio.horta_id == horta.id)
        .where(Irrigacao.data_prevista >= data_inicio, Irrigacao.data_prevista <= data_fim)
        .options(
            joinedload(Irrigacao.usuario),
            joinedload(Irrigacao.plantio).joinedload(Plantio.especie),
        )
    ).unique().all()
    for irrigacao in irrigacoes:
        plantio = irrigacao.plantio
        if irrigacao.data_realizada is None and plantio.situacao == SITUACAO_COLHIDO:
            continue
        eventos.append((
            EventoCronograma(
                **base(plantio, "irrigacao", irrigacao.data_prevista),
                irrigacao_id=irrigacao.id,
                turno=irrigacao.turno,
                status=status_irrigacao(irrigacao.data_prevista, irrigacao.data_realizada, hoje),
                data_realizada=irrigacao.data_realizada,
                usuario_nome=identificar_autor(
                    usuario, irrigacao.usuario_id,
                    irrigacao.usuario.nome if irrigacao.usuario else None,
                )[1],
            ),
            irrigacao.id,
        ))

    eventos.sort(key=lambda par: (par[0].data, ORDEM_DO_TIPO[par[0].tipo],
                                  par[0].turno or "", par[1]))
    lista = [evento for evento, _ in eventos]

    resumo = ResumoCronograma(
        plantios=sum(e.tipo == "plantio" for e in lista),
        irrigacoes=sum(e.tipo == "irrigacao" for e in lista),
        irrigacoes_atrasadas=sum(e.status == "atrasada" for e in lista),
        colheitas_previstas=sum(e.tipo == "colheita_prevista" for e in lista),
    )
    return CronogramaResposta(horta_id=horta.id, data_inicio=data_inicio, data_fim=data_fim,
                              resumo=resumo, eventos=lista)
