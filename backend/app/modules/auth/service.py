from backend.app.core.exceptions import NaoAutenticado, Conflito
from backend.app.core.security import gerar_hash_senha, verificar_senha, criar_token_acesso
from backend.app.modules.usuarios.models import Usuario
from backend.app.modules.auth.schemas import CadastroAdministrador, LoginEntrada
from backend.app.modules.usuarios.service import buscar_por_email, criar_administrador
from sqlalchemy.orm import Session



def cadastrar_administrador(db: Session, dados: CadastroAdministrador) -> Usuario:
    if buscar_por_email(db, dados.email) is not None:
        raise Conflito("Já existe um usuário com este e-mail.", campo="email")

    senha_hash = gerar_hash_senha(dados.senha)
    return criar_administrador(db, dados.nome, dados.email, senha_hash, dados.telefone)

def autenticar(db: Session, dados: LoginEntrada) -> str:
    usuario = buscar_por_email(db, dados.email)

    if usuario is None or not verificar_senha(dados.senha, usuario.senha):
        raise NaoAutenticado("E-mail ou senha incorretos.")

    if not usuario.ativo:
        raise NaoAutenticado("Usuário inativo. Procure o administrador.")

    return criar_token_acesso(usuario.id)