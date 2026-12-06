from backend.app.core.deps import get_db, get_usuario_atual
from backend.app.modules.alertas import service
from backend.app.modules.alertas.schemas import AlertasResposta
from backend.app.modules.usuarios.models import Usuario
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

router = APIRouter(prefix="/alertas", tags=["Alertas"])


@router.get("", response_model=AlertasResposta)
def listar(horta_id: int | None = None, db: Session = Depends(get_db),
           usuario: Usuario = Depends(get_usuario_atual)):
    return service.listar_alertas(db, usuario, horta_id)
