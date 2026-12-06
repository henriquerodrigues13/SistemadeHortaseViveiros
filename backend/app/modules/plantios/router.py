from backend.app.core.deps import get_db, get_usuario_atual
from backend.app.modules.plantios import service
from backend.app.modules.plantios.schemas import PlantioAtualizacao, PlantioEntrada, PlantioResposta
from backend.app.modules.usuarios.models import Usuario
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

router = APIRouter(prefix="/plantios", tags=["Plantios"])


@router.post("", response_model=PlantioResposta, status_code=status.HTTP_201_CREATED)
def registrar(dados: PlantioEntrada, db: Session = Depends(get_db),
              usuario: Usuario = Depends(get_usuario_atual)):
    plantio = service.registrar_plantio(db, usuario, dados)
    return service.montar_resposta(db, plantio, usuario)


@router.get("/{plantio_id}", response_model=PlantioResposta)
def obter(plantio_id: int, db: Session = Depends(get_db),
          usuario: Usuario = Depends(get_usuario_atual)):
    plantio = service.obter_plantio(db, usuario, plantio_id)
    return service.montar_resposta(db, plantio, usuario)


@router.patch("/{plantio_id}", response_model=PlantioResposta)
def atualizar(plantio_id: int, dados: PlantioAtualizacao, db: Session = Depends(get_db),
              usuario: Usuario = Depends(get_usuario_atual)):
    plantio = service.atualizar_plantio(db, usuario, plantio_id, dados)
    return service.montar_resposta(db, plantio, usuario)


@router.delete("/{plantio_id}", status_code=status.HTTP_204_NO_CONTENT)
def remover(plantio_id: int, db: Session = Depends(get_db),
            usuario: Usuario = Depends(get_usuario_atual)):
    service.remover_plantio(db, usuario, plantio_id)
