from fastapi import APIRouter, Depends, status
from backend.app.core.deps import get_db, exigir_perfil
from sqlalchemy.orm import Session
from backend.app.modules.usuarios.schemas import ResponsavelResposta, ResponsavelEntrada
from backend.app.modules.usuarios.models import Usuario, PERFIL_ADMIN
from backend.app.modules.usuarios import service

router = APIRouter(prefix="/responsaveis", tags=["Responsaveis"])

@router.post("", status_code=status.HTTP_201_CREATED, response_model=ResponsavelResposta)
def criar_responsavel(dados: ResponsavelEntrada, db: Session = Depends(get_db),
                      usuario: Usuario = Depends(exigir_perfil(PERFIL_ADMIN))):
    return service.cadastrar_responsavel(db, usuario, dados)