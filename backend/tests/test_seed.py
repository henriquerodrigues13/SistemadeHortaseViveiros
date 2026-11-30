from types import SimpleNamespace

import pytest
from pydantic import SecretStr

from backend.app.core import seed
from backend.app.core.security import verificar_senha
from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_ROOT, Usuario

EMAIL = "hoot@exemplo.com"
SENHA = "senha-do-hoot-123"


@pytest.fixture(autouse=True)
def configuracao_do_root(monkeypatch):
    """Dados do Root usados nestes testes, no lugar dos valores do .env."""
    falsa = SimpleNamespace(
        admin_hoot_nome="Hoot",
        admin_hoot_email=EMAIL,
        admin_hoot_senha=SecretStr(SENHA),
    )
    monkeypatch.setattr(seed, "get_settings", lambda: falsa)
    return falsa


def todos(db):
    return db.query(Usuario).all()


def test_cria_o_root_na_primeira_execucao(db):
    seed.criar_root_se_nao_existir(db)

    usuarios = todos(db)
    assert len(usuarios) == 1
    root = usuarios[0]
    assert root.email == EMAIL
    assert root.nome == "Hoot"
    assert root.tipo_perfil == PERFIL_ROOT
    assert root.ativo is True


def test_guarda_a_senha_como_hash(db):
    seed.criar_root_se_nao_existir(db)

    root = todos(db)[0]
    assert root.senha != SENHA
    assert root.senha.startswith("$argon2id$")
    assert verificar_senha(SENHA, root.senha)


def test_nao_duplica_nas_execucoes_seguintes(db):
    seed.criar_root_se_nao_existir(db)
    seed.criar_root_se_nao_existir(db)
    seed.criar_root_se_nao_existir(db)

    assert len(todos(db)) == 1


def test_normaliza_o_email_do_env(db, configuracao_do_root):
    configuracao_do_root.admin_hoot_email = "  Hoot@Exemplo.COM "

    seed.criar_root_se_nao_existir(db)
    seed.criar_root_se_nao_existir(db)

    usuarios = todos(db)
    assert len(usuarios) == 1
    assert usuarios[0].email == EMAIL


def test_nao_altera_usuario_que_ja_tem_o_mesmo_email(db):
    existente = Usuario(
        nome="Outra Pessoa",
        email=EMAIL,
        senha="hash-qualquer",
        tipo_perfil=PERFIL_ADMIN,
        ativo=True,
    )
    db.add(existente)
    db.commit()

    seed.criar_root_se_nao_existir(db)

    usuarios = todos(db)
    assert len(usuarios) == 1
    assert usuarios[0].tipo_perfil == PERFIL_ADMIN
    assert usuarios[0].senha == "hash-qualquer"


def test_root_consegue_fazer_login(client, db):
    seed.criar_root_se_nao_existir(db)

    login = client.post("/auth/login", json={"email": EMAIL, "senha": SENHA})
    assert login.status_code == 200

    token = login.json()["access_token"]
    eu = client.get("/auth/eu", headers={"Authorization": f"Bearer {token}"})
    assert eu.status_code == 200
    assert eu.json()["tipo_perfil"] == PERFIL_ROOT
