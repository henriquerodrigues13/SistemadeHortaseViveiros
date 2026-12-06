from backend.app.core.deps import get_db, get_usuario_atual
from backend.app.modules.plantios import service
from backend.app.modules.plantios.schemas import IrrigacaoRegistro, IrrigacaoResposta
from backend.app.modules.usuarios.models import Usuario
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

router = APIRouter(prefix="/irrigacoes", tags=["Irrigações"])


@router.post("/{irrigacao_id}/realizar", response_model=IrrigacaoResposta)
def registrar(irrigacao_id: int, dados: IrrigacaoRegistro | None = None,
              db: Session = Depends(get_db), usuario: Usuario = Depends(get_usuario_atual)):
    data = dados.data_realizada if dados else None
    irrigacao = service.registrar_irrigacao(db, usuario, irrigacao_id, data)
    return service.montar_irrigacao(irrigacao)


@router.delete("/{irrigacao_id}/realizar", response_model=IrrigacaoResposta)
def desfazer(irrigacao_id: int, db: Session = Depends(get_db),
             usuario: Usuario = Depends(get_usuario_atual)):
    irrigacao = service.desfazer_irrigacao(db, usuario, irrigacao_id)
    return service.montar_irrigacao(irrigacao)
