from sqlalchemy import select
from sqlalchemy.orm import Session
from backend.app.core.exceptions import NaoEncontrado, AcessoNegado, Conflito, RegraViolada
from backend.app.core.permissoes import garantir_acesso_horta
from backend.app.core.security import gerar_hash_senha
from backend.app.modules.usuarios.models import Usuario
from backend.app.modules.usuarios.models import (PERFIL_ADMIN, PERFIL_RESPONSAVEL)
from backend.app.modules.hortas.models import Horta
from backend.app.modules.usuarios.schemas import ResponsavelEntrada


def buscar_por_email(db: Session, email: str) -> Usuario | None:
    return db.scalars(select(Usuario).where(Usuario.email == email)).first()

def criar_administrador(db: Session, nome: str, email: str, senha_hash: str, telefone: str | None) -> Usuario:
    usuario = Usuario(nome=nome, email=email, senha=senha_hash, tipo_perfil=PERFIL_ADMIN, telefone=telefone)
    db.add(usuario)
    db.commit()
    db.refresh(usuario)
    return usuario

def criar_responsavel(db: Session, nome: str, email: str, senha_hash: str, telefone: str | None, horta_id: int) -> Usuario:
    usuario = Usuario(nome=nome, email= email, senha=senha_hash, tipo_perfil= PERFIL_RESPONSAVEL ,telefone=telefone, horta_id=horta_id, ativo=True)
    db.add(usuario)
    db.commit()
    db.refresh(usuario)
    return usuario


def cadastrar_responsavel(db: Session, administrador: Usuario, dados: ResponsavelEntrada) -> Usuario:
    horta = db.get(Horta, dados.horta_id)
    if horta is None:
        raise NaoEncontrado("Horta não encontrada.")

    garantir_acesso_horta(administrador, horta)

    if not horta.ativo:
        raise RegraViolada("Esta horta está inativa e não pode receber responsáveis.")

    if buscar_por_email(db, dados.email) is not None:
        raise Conflito("Já existe um usuário com este e-mail.", campo="email")

    senha_hash = gerar_hash_senha(dados.senha)
    return criar_responsavel(db, nome=dados.nome, email=dados.email,
                             senha_hash=senha_hash, telefone=dados.telefone,
                             horta_id=horta.id)

