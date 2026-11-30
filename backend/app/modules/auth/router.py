from backend.app.core.deps import get_usuario_atual, exigir_perfil
from backend.app.modules.auth.schemas import *
from backend.app.core.deps import get_db
from backend.app.modules.usuarios.models import Usuario
from backend.app.modules.auth import service
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session
from backend.app.modules.usuarios.models import (PERFIL_ROOT, PERFIL_ADMIN, PERFIL_RESPONSAVEL)

router = APIRouter(prefix="/auth", tags=["Autenticação"])

@router.post("/cadastro", response_model=UsuarioResposta, status_code=status.HTTP_201_CREATED)
def cadastrar(dados: CadastroAdministrador, db: Session = Depends(get_db)):
    return service.cadastrar_administrador(db, dados)

@router.post("/login", response_model=TokenResposta, status_code=status.HTTP_200_OK)
def login(dados: LoginEntrada, db: Session = Depends(get_db)):
    token = service.autenticar(db, dados)
    return TokenResposta(access_token=token, token_type="bearer")

@router.get("/eu", response_model=UsuarioResposta)
def quem_sou_eu(usuario: Usuario = Depends(get_usuario_atual)):
    return usuario

@router.get("/so-root")
def so_root(usuario: Usuario = Depends(exigir_perfil(PERFIL_ROOT))):
    return {"ok": True}