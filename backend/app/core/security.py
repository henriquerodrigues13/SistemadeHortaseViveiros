from pwdlib import PasswordHash
import jwt
from datetime import datetime, timedelta, timezone

senha_hasher = PasswordHash.recommended()

def gerar_hash_senha(senha: str) -> str:
    return senha_hasher.hash(senha)

def verificar_senha(senha: str, senha_hash: str) -> bool:
    return senha_hasher.verify(senha, senha_hash)

def criar_token_acesso(usuario_id: int) -> str:
    from backend.app.core.config import get_settings

    settings = get_settings()

    expira_em = datetime.now(timezone.utc) + timedelta(minutes=settings.jwt_expira_minutos)
    conteudo = {"sub": str(usuario_id), "exp": expira_em}
    return jwt.encode(conteudo, settings.jwt_secret_key.get_secret_value(), algorithm= settings.jwt_algorithm)

def ler_token_acesso(token: str) -> int | None:
    from backend.app.core.config import get_settings

    settings = get_settings()

    try:
        dados = jwt.decode(token, settings.jwt_secret_key.get_secret_value(), algorithms=[settings.jwt_algorithm])
        return int(dados["sub"])
    except (jwt.InvalidTokenError, KeyError, ValueError):
        return None