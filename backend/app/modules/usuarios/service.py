from sqlalchemy import select
from sqlalchemy.orm import Session
from backend.app.modules.usuarios.models import Usuario
from backend.app.modules.usuarios.models import (PERFIL_ADMIN)


def buscar_por_email(db: Session, email: str) -> Usuario | None:
    return db.scalars(select(Usuario).where(Usuario.email == email)).first()

def criar_administrador(db: Session, nome: str, email: str, senha_hash: str, telefone: str | None) -> Usuario:
    usuario = Usuario(nome=nome, email=email, senha=senha_hash, tipo_perfil=PERFIL_ADMIN, telefone=telefone)
    db.add(usuario)
    db.commit()
    db.refresh(usuario)
    return usuario