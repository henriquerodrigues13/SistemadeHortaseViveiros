from backend.app.core.deps import get_db, get_usuario_atual
from backend.app.modules.colheitas import service
from backend.app.modules.colheitas.schemas import ColheitaEntrada, ColheitaResposta
from backend.app.modules.usuarios.models import Usuario
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

router = APIRouter(prefix="/colheitas", tags=["Colheitas"])


@router.post("", response_model=ColheitaResposta, status_code=status.HTTP_201_CREATED)
def registrar(dados: ColheitaEntrada, db: Session = Depends(get_db),
              usuario: Usuario = Depends(get_usuario_atual)):
    return service.montar_resposta(service.registrar_colheita(db, usuario, dados))


@router.get("", response_model=list[ColheitaResposta])
def listar(plantio_id: int, db: Session = Depends(get_db),
           usuario: Usuario = Depends(get_usuario_atual)):
    return [service.montar_resposta(c) for c in service.listar_colheitas(db, usuario, plantio_id)]
