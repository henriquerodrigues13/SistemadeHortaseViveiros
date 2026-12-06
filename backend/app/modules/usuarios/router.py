from fastapi import APIRouter, Depends, status
from backend.app.core.deps import get_db, exigir_perfil
from sqlalchemy.orm import Session
from backend.app.modules.usuarios.schemas import ResponsavelResposta, ResponsavelEntrada, ResponsavelAtualizacao
from backend.app.modules.usuarios.models import Usuario, PERFIL_ADMIN, PERFIL_ROOT
from backend.app.modules.usuarios import service

router = APIRouter(prefix="/responsaveis", tags=["Responsaveis"])

@router.post("", status_code=status.HTTP_201_CREATED, response_model=ResponsavelResposta)
def criar_responsavel(dados: ResponsavelEntrada, db: Session = Depends(get_db),
                      usuario: Usuario = Depends(exigir_perfil(PERFIL_ADMIN))):
    return service.cadastrar_responsavel(db, usuario, dados)


@router.get("", response_model=list[ResponsavelResposta])
def listar_responsaveis(db: Session = Depends(get_db),
                        usuario: Usuario = Depends(exigir_perfil(PERFIL_ADMIN, PERFIL_ROOT))):
    return service.listar_responsaveis(db, usuario)


@router.get("/{responsavel_id}", response_model=ResponsavelResposta)
def buscar_responsavel(responsavel_id: int, db: Session = Depends(get_db),
                       usuario: Usuario = Depends(exigir_perfil(PERFIL_ADMIN, PERFIL_ROOT))):
    return service.buscar_responsavel(db, usuario, responsavel_id)


@router.patch("/{responsavel_id}", response_model=ResponsavelResposta)
def atualizar_responsavel(responsavel_id: int, dados: ResponsavelAtualizacao,
                          db: Session = Depends(get_db),
                          usuario: Usuario = Depends(exigir_perfil(PERFIL_ADMIN, PERFIL_ROOT))):
    return service.atualizar_responsavel(db, usuario, responsavel_id, dados)
