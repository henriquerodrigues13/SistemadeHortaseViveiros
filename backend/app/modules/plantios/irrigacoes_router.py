from datetime import date

from backend.app.core.deps import get_db, get_usuario_atual
from backend.app.modules.plantios import cronograma, service
from backend.app.modules.plantios.schemas import (
    CronogramaResposta,
    HistoricoIrrigacao,
    IrrigacaoRegistro,
    IrrigacaoResposta,
)
from backend.app.modules.usuarios.models import Usuario
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

router = APIRouter(prefix="/irrigacoes", tags=["Irrigações"])


@router.post("/{irrigacao_id}/realizar", response_model=IrrigacaoResposta)
def registrar(irrigacao_id: int, dados: IrrigacaoRegistro | None = None,
              db: Session = Depends(get_db), usuario: Usuario = Depends(get_usuario_atual)):
    data = dados.data_realizada if dados else None
    irrigacao = service.registrar_irrigacao(db, usuario, irrigacao_id, data)
    return service.montar_irrigacao(irrigacao, usuario)


@router.delete("/{irrigacao_id}/realizar", response_model=IrrigacaoResposta)
def desfazer(irrigacao_id: int, db: Session = Depends(get_db),
             usuario: Usuario = Depends(get_usuario_atual)):
    irrigacao = service.desfazer_irrigacao(db, usuario, irrigacao_id)
    return service.montar_irrigacao(irrigacao, usuario)


# Fica em /hortas/{id}/irrigacoes, mas é das irrigações; por isso mora neste arquivo.
router_hortas = APIRouter(prefix="/hortas", tags=["Irrigações"])


@router_hortas.get("/{horta_id}/irrigacoes", response_model=list[HistoricoIrrigacao])
def historico(horta_id: int, data_inicio: date | None = None, data_fim: date | None = None,
              db: Session = Depends(get_db), usuario: Usuario = Depends(get_usuario_atual)):
    return service.historico_irrigacoes(db, usuario, horta_id, data_inicio, data_fim)


@router_hortas.get("/{horta_id}/cronograma", response_model=CronogramaResposta)
def cronograma_da_horta(horta_id: int, data_inicio: date, data_fim: date,
                        db: Session = Depends(get_db),
                        usuario: Usuario = Depends(get_usuario_atual)):
    return cronograma.cronograma_da_horta(db, usuario, horta_id, data_inicio, data_fim)
