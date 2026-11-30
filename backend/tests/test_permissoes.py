import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from backend.app.core.deps import exigir_perfil, get_db
from backend.app.core.exceptions import AcessoNegado, registrar_handlers
from backend.app.core.permissoes import garantir_acesso_horta
from backend.app.core.security import criar_token_acesso
from backend.app.modules.hortas.models import Horta
from backend.app.modules.usuarios.models import (
    PERFIL_ADMIN,
    PERFIL_RESPONSAVEL,
    PERFIL_ROOT,
    Usuario,
)


# ---------- apoio ----------

def criar_usuario(db, perfil, email=None, horta_id=None):
    """Grava um usuário do perfil pedido e devolve o objeto."""
    usuario = Usuario(
        nome=f"Usuário {perfil}",
        email=email or f"{perfil}@teste.com",
        senha="hash-qualquer",
        tipo_perfil=perfil,
        ativo=True,
        horta_id=horta_id,
    )
    db.add(usuario)
    db.commit()
    db.refresh(usuario)
    return usuario


def cabecalho(usuario):
    return {"Authorization": f"Bearer {criar_token_acesso(usuario.id)}"}


def cliente_com_rota(db, *perfis):
    """Mini-app com uma única rota protegida por exigir_perfil(*perfis)."""
    app = FastAPI()
    registrar_handlers(app)

    @app.get("/protegida")
    def protegida(usuario: Usuario = Depends(exigir_perfil(*perfis))):
        return {"id": usuario.id}

    app.dependency_overrides[get_db] = lambda: db
    return TestClient(app)


# ---------- exigir_perfil (acesso por função) ----------

def test_exigir_perfil_sem_token_retorna_401(db):
    client = cliente_com_rota(db, PERFIL_ROOT)

    assert client.get("/protegida").status_code == 401


def test_exigir_perfil_libera_perfil_permitido(db):
    admin = criar_usuario(db, PERFIL_ADMIN)
    client = cliente_com_rota(db, PERFIL_ADMIN)

    resposta = client.get("/protegida", headers=cabecalho(admin))

    assert resposta.status_code == 200
    assert resposta.json()["id"] == admin.id


def test_exigir_perfil_nega_perfil_fora_da_lista_com_motivo(db):
    admin = criar_usuario(db, PERFIL_ADMIN)
    client = cliente_com_rota(db, PERFIL_ROOT)

    resposta = client.get("/protegida", headers=cabecalho(admin))

    assert resposta.status_code == 403
    assert PERFIL_ROOT in resposta.json()["mensagem"]


@pytest.mark.parametrize(
    "perfil, esperado",
    [
        (PERFIL_ROOT, 200),
        (PERFIL_ADMIN, 200),
        (PERFIL_RESPONSAVEL, 403),
    ],
)
def test_exigir_perfil_com_varios_perfis(db, perfil, esperado):
    usuario = criar_usuario(db, perfil)
    client = cliente_com_rota(db, PERFIL_ROOT, PERFIL_ADMIN)

    resposta = client.get("/protegida", headers=cabecalho(usuario))

    assert resposta.status_code == esperado


# ---------- garantir_acesso_horta (acesso por horta) ----------
# São testes de regra pura: usam objetos em memória, sem banco.

def horta(id=10, dono=1):
    return Horta(id=id, usuario_id=dono)


def test_root_acessa_qualquer_horta():
    root = Usuario(id=99, tipo_perfil=PERFIL_ROOT)

    garantir_acesso_horta(root, horta(dono=1))  # não deve levantar erro


def test_administrador_acessa_a_propria_horta():
    admin = Usuario(id=1, tipo_perfil=PERFIL_ADMIN)

    garantir_acesso_horta(admin, horta(dono=1))


def test_administrador_nao_acessa_horta_de_outro():
    admin = Usuario(id=2, tipo_perfil=PERFIL_ADMIN)

    with pytest.raises(AcessoNegado):
        garantir_acesso_horta(admin, horta(dono=1))


def test_responsavel_acessa_a_sua_horta():
    responsavel = Usuario(id=5, tipo_perfil=PERFIL_RESPONSAVEL, horta_id=10)

    garantir_acesso_horta(responsavel, horta(id=10))


def test_responsavel_nao_acessa_outra_horta():
    responsavel = Usuario(id=5, tipo_perfil=PERFIL_RESPONSAVEL, horta_id=11)

    with pytest.raises(AcessoNegado):
        garantir_acesso_horta(responsavel, horta(id=10))


def test_responsavel_sem_horta_nao_acessa_nenhuma():
    responsavel = Usuario(id=5, tipo_perfil=PERFIL_RESPONSAVEL, horta_id=None)

    with pytest.raises(AcessoNegado):
        garantir_acesso_horta(responsavel, horta(id=10))


def test_responsavel_com_mesmo_id_do_dono_nao_ganha_acesso_de_administrador():
    # o id coincide com o dono da horta, mas o perfil é de responsável
    responsavel = Usuario(id=1, tipo_perfil=PERFIL_RESPONSAVEL, horta_id=11)

    with pytest.raises(AcessoNegado):
        garantir_acesso_horta(responsavel, horta(id=10, dono=1))


def test_administrador_com_horta_id_igual_nao_ganha_acesso_de_responsavel():
    # o horta_id coincide com a horta, mas o perfil é de administrador de outra
    admin = Usuario(id=2, tipo_perfil=PERFIL_ADMIN, horta_id=10)

    with pytest.raises(AcessoNegado):
        garantir_acesso_horta(admin, horta(id=10, dono=1))

