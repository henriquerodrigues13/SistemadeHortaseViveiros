from typing import Annotated
from collections.abc import Generator
from backend.app.core.database import SessionLocal

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from backend.app.core.exceptions import NaoAutenticado, AcessoNegado
from backend.app.core.security import ler_token_acesso
from backend.app.modules.usuarios.models import Usuario

from backend.app.core.database import get_db

esquema_bearer = HTTPBearer(auto_error=False)

DbSession = Annotated[Session, Depends(get_db)]

def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def get_usuario_atual(
    credenciais: HTTPAuthorizationCredentials | None = Depends(esquema_bearer),
    db: Session = Depends(get_db),) -> Usuario:
    if credenciais is None:
        raise NaoAutenticado("Token não informado.")

    usuario_id = ler_token_acesso(credenciais.credentials)
    if usuario_id is None:
        raise NaoAutenticado("Token inválido ou expirado.")

    usuario = db.get(Usuario, usuario_id)
    if usuario is None or not usuario.ativo:
        raise NaoAutenticado("Usuário não encontrado ou inativo.")

    return usuario

def exigir_perfil(*perfis: str):
    def depedencia(usuario: Usuario = Depends(get_usuario_atual)):
        if usuario.tipo_perfil not in perfis:
            raise AcessoNegado("Acesso restrito aos perfis: " + ", ".join(perfis) + ".")
        return usuario
    return depedencia