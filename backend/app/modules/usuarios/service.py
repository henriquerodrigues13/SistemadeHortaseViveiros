from sqlalchemy import select
from sqlalchemy.orm import Session
from backend.app.core.exceptions import NaoEncontrado, AcessoNegado, Conflito, RegraViolada
from backend.app.core.permissoes import garantir_acesso_horta
from backend.app.core.security import gerar_hash_senha
from backend.app.modules.usuarios.models import Usuario, PERFIL_ROOT
from backend.app.modules.usuarios.models import (PERFIL_ADMIN, PERFIL_RESPONSAVEL)
from backend.app.modules.hortas.models import Horta
from backend.app.modules.usuarios.schemas import ResponsavelEntrada, ResponsavelAtualizacao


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

def listar_responsaveis(db: Session, usuario: Usuario) -> list[Usuario]:
    consulta = select(Usuario).where(Usuario.tipo_perfil == PERFIL_RESPONSAVEL)
    if usuario.tipo_perfil == PERFIL_ADMIN:
        consulta = consulta.join(Horta, Horta.id == Usuario.horta_id).where(Horta.usuario_id == usuario.id)
    elif usuario.tipo_perfil != PERFIL_ROOT:
        raise AcessoNegado("Você não tem acesso a essas informações.")
    return list(db.scalars(consulta.order_by(Usuario.id)).all())


def buscar_responsavel(db: Session, usuario: Usuario, responsavel_id: int) -> Usuario:
    responsavel = db.get(Usuario, responsavel_id)
    if responsavel is None or responsavel.tipo_perfil != PERFIL_RESPONSAVEL:
        raise NaoEncontrado("Responsável não encontrado.")

    if responsavel.horta is not None:
        garantir_acesso_horta(usuario, responsavel.horta)
    elif usuario.tipo_perfil != PERFIL_ROOT:
        raise AcessoNegado("Você não tem acesso a este responsável.")
    return responsavel


def atualizar_responsavel(db: Session, usuario: Usuario, responsavel_id: int,
                          dados: ResponsavelAtualizacao) -> Usuario:
    responsavel = buscar_responsavel(db, usuario, responsavel_id)
    campos = dados.model_dump(exclude_unset=True)

    # nome, ativo e horta_id não aceitam null; telefone aceita (limpar o contato)
    for campo in ("nome", "ativo", "horta_id"):
        if campo in campos and campos[campo] is None:
            del campos[campo]

    nova_horta_id = campos.get("horta_id")
    if nova_horta_id is not None and nova_horta_id != responsavel.horta_id:
        destino = db.get(Horta, nova_horta_id)
        if destino is None:
            raise NaoEncontrado("Horta de destino não encontrada.")
        dono_atual = responsavel.horta.usuario_id if responsavel.horta else None
        if dono_atual is not None and destino.usuario_id != dono_atual:
            raise AcessoNegado("A horta de destino deve ser do mesmo administrador.")
        garantir_acesso_horta(usuario, destino)
        if not destino.ativo:
            raise RegraViolada("A horta de destino está inativa.")

    for campo, valor in campos.items():
        setattr(responsavel, campo, valor)
    db.commit()
    db.refresh(responsavel)
    return responsavel
