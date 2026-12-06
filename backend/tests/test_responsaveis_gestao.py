from backend.app.core.security import gerar_hash_senha
from backend.app.modules.usuarios.models import PERFIL_RESPONSAVEL, PERFIL_ROOT, Usuario
from backend.tests.test_responsaveis import (
    admin_e_horta, cabecalho, criar_horta_no_banco, criar_usuario, cadastrar,
)


def cenario(db):
    """Dois administradores, cada um com uma horta e um responsável."""
    admin1, horta1 = admin_e_horta(db, email="a1@teste.com")
    admin2, horta2 = admin_e_horta(db, email="a2@teste.com")
    rep1 = criar_usuario(db, PERFIL_RESPONSAVEL, email="r1@teste.com", horta_id=horta1.id)
    rep2 = criar_usuario(db, PERFIL_RESPONSAVEL, email="r2@teste.com", horta_id=horta2.id)
    return admin1, horta1, rep1, admin2, horta2, rep2


# ---------- listar ----------

def test_admin_lista_so_os_seus_responsaveis(client, db):
    admin1, _, rep1, *_ = cenario(db)
    r = client.get("/responsaveis", headers=cabecalho(admin1))
    assert r.status_code == 200
    assert [x["id"] for x in r.json()] == [rep1.id]


def test_root_lista_todos(client, db):
    _, _, rep1, _, _, rep2 = cenario(db)
    root = criar_usuario(db, PERFIL_ROOT)
    r = client.get("/responsaveis", headers=cabecalho(root))
    assert {x["id"] for x in r.json()} == {rep1.id, rep2.id}


def test_lista_nao_devolve_senha_nem_admins(client, db):
    admin1, *_ = cenario(db)
    corpo = client.get("/responsaveis", headers=cabecalho(admin1)).json()
    assert all("senha" not in x and x["tipo_perfil"] == "rep" for x in corpo)


def test_responsavel_nao_lista_nem_ve_outros(client, db):
    _, _, rep1, _, _, rep2 = cenario(db)
    assert client.get("/responsaveis", headers=cabecalho(rep1)).status_code == 403
    assert client.get(f"/responsaveis/{rep2.id}", headers=cabecalho(rep1)).status_code == 403
    assert client.patch(f"/responsaveis/{rep1.id}", json={"nome": "Novo"},
                        headers=cabecalho(rep1)).status_code == 403


def test_sem_token_401(client, db):
    assert client.get("/responsaveis").status_code == 401


# ---------- buscar ----------

def test_admin_busca_o_seu_responsavel(client, db):
    admin1, _, rep1, *_ = cenario(db)
    r = client.get(f"/responsaveis/{rep1.id}", headers=cabecalho(admin1))
    assert r.status_code == 200 and r.json()["email"] == "r1@teste.com"


def test_admin_nao_busca_responsavel_de_outro_admin(client, db):
    admin1, _, _, _, _, rep2 = cenario(db)
    assert client.get(f"/responsaveis/{rep2.id}", headers=cabecalho(admin1)).status_code == 403


def test_busca_inexistente_ou_nao_responsavel_404(client, db):
    admin1, *_ = cenario(db)
    assert client.get("/responsaveis/9999", headers=cabecalho(admin1)).status_code == 404
    assert client.get(f"/responsaveis/{admin1.id}", headers=cabecalho(admin1)).status_code == 404


# ---------- editar ----------

def test_edita_nome_e_telefone(client, db):
    admin1, _, rep1, *_ = cenario(db)
    r = client.patch(f"/responsaveis/{rep1.id}", headers=cabecalho(admin1),
                     json={"nome": "Maria Lima", "telefone": "91988887777"})
    assert r.status_code == 200
    assert r.json()["nome"] == "Maria Lima" and r.json()["telefone"] == "91988887777"


def test_patch_nao_altera_email_senha_nem_perfil(client, db):
    admin1, _, rep1, *_ = cenario(db)
    client.patch(f"/responsaveis/{rep1.id}", headers=cabecalho(admin1),
                 json={"email": "x@x.com", "senha": "outra12345", "tipo_perfil": "adm"})
    db.expire_all()
    u = db.get(Usuario, rep1.id)
    assert u.email == "r1@teste.com" and u.senha == "hash-qualquer" and u.tipo_perfil == "rep"


def test_nome_null_e_ignorado(client, db):
    admin1, _, rep1, *_ = cenario(db)
    r = client.patch(f"/responsaveis/{rep1.id}", json={"nome": None}, headers=cabecalho(admin1))
    assert r.status_code == 200 and r.json()["nome"] == "Usuário rep"


def test_admin_edita_responsavel_de_outro_403(client, db):
    admin1, _, _, _, _, rep2 = cenario(db)
    r = client.patch(f"/responsaveis/{rep2.id}", json={"nome": "Hack"}, headers=cabecalho(admin1))
    assert r.status_code == 403


def test_root_edita(client, db):
    _, _, rep1, *_ = cenario(db)
    root = criar_usuario(db, PERFIL_ROOT)
    r = client.patch(f"/responsaveis/{rep1.id}", json={"nome": "Pelo Root"}, headers=cabecalho(root))
    assert r.status_code == 200


# ---------- trocar de horta ----------

def test_troca_para_outra_horta_do_mesmo_admin(client, db):
    admin1, _, rep1, *_ = cenario(db)
    nova = criar_horta_no_banco(db, admin1, nome="Horta B")
    r = client.patch(f"/responsaveis/{rep1.id}", json={"horta_id": nova.id}, headers=cabecalho(admin1))
    assert r.status_code == 200 and r.json()["horta_id"] == nova.id


def test_troca_para_horta_de_outro_admin_403(client, db):
    admin1, _, rep1, _, horta2, _ = cenario(db)
    r = client.patch(f"/responsaveis/{rep1.id}", json={"horta_id": horta2.id}, headers=cabecalho(admin1))
    assert r.status_code == 403


def test_root_nao_move_para_horta_de_outro_admin(client, db):
    _, _, rep1, _, horta2, _ = cenario(db)
    root = criar_usuario(db, PERFIL_ROOT)
    r = client.patch(f"/responsaveis/{rep1.id}", json={"horta_id": horta2.id}, headers=cabecalho(root))
    assert r.status_code == 403


def test_troca_para_horta_inativa_422(client, db):
    admin1, _, rep1, *_ = cenario(db)
    inativa = criar_horta_no_banco(db, admin1, nome="Parada", ativo=False)
    r = client.patch(f"/responsaveis/{rep1.id}", json={"horta_id": inativa.id}, headers=cabecalho(admin1))
    assert r.status_code == 422 and r.json()["codigo"] == "REGRA_DE_NEGOCIO"


def test_troca_para_horta_inexistente_404(client, db):
    admin1, _, rep1, *_ = cenario(db)
    r = client.patch(f"/responsaveis/{rep1.id}", json={"horta_id": 9999}, headers=cabecalho(admin1))
    assert r.status_code == 404


# ---------- inativar e login ----------

def test_inativar_nao_apaga_registro(client, db):
    admin1, _, rep1, *_ = cenario(db)
    r = client.patch(f"/responsaveis/{rep1.id}", json={"ativo": False}, headers=cabecalho(admin1))
    assert r.status_code == 200 and r.json()["ativo"] is False
    db.expire_all()
    assert db.get(Usuario, rep1.id) is not None


def test_responsavel_inativo_nao_faz_login(client, db):
    admin1, horta1 = admin_e_horta(db)
    cadastrar(client, admin1, horta1.id)
    login = {"email": "lucas@exemplo.com", "senha": "senha12345"}
    assert client.post("/auth/login", json=login).status_code == 200

    lucas = db.query(Usuario).filter_by(email="lucas@exemplo.com").one()
    client.patch(f"/responsaveis/{lucas.id}", json={"ativo": False}, headers=cabecalho(admin1))
    assert client.post("/auth/login", json=login).status_code == 401


def test_token_de_responsavel_inativado_para_de_valer(client, db):
    admin1, _, rep1, *_ = cenario(db)
    token = cabecalho(rep1)
    assert client.get("/auth/eu", headers=token).status_code == 200
    client.patch(f"/responsaveis/{rep1.id}", json={"ativo": False}, headers=cabecalho(admin1))
    assert client.get("/auth/eu", headers=token).status_code == 401
