from backend.app.core.config import get_settings
from backend.app.core.security import gerar_hash_senha
from backend.app.modules.usuarios.models import PERFIL_ROOT
from backend.app.modules.usuarios.models import Usuario
from backend.app.modules.usuarios.service import buscar_por_email
from sqlalchemy.orm import Session


def criar_root_se_nao_existir(db: Session) -> None:
    settings = get_settings()
    email = settings.admin_hoot_email.strip().lower()

    if buscar_por_email(db, email) is not None:
        return

    root = Usuario(
        nome=settings.admin_hoot_nome,
        email=email,
        senha=gerar_hash_senha(settings.admin_hoot_senha.get_secret_value()),
        tipo_perfil=PERFIL_ROOT,
        ativo=True,
    )
    db.add(root)
    db.commit()