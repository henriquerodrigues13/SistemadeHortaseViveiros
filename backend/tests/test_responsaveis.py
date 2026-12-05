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


def criar_horta_no_banco(db, dono, **alteracoes):
    dados = {
        "nome": "Horta Comunitária",
        "localizacao": "Centro",
        "area": 10,
        "capacidade_plantas": 100,
        "tipo": "horta",
        "ativo": True,
        "usuario_id": dono.id,
        **alteracoes,
    }
    horta = Horta(**dados)
    db.add(horta)
    db.commit()
    db.refresh(horta)
    return horta


def admin_e_horta(db, email="admin@teste.com", **alteracoes):
    admin = criar_usuario(db, PERFIL_ADMIN, email=email)
    return admin, criar_horta_no_banco(db, admin, **alteracoes)


def dados_responsavel(horta_id, **alteracoes):
    return {
        "nome": "Lucas Souza",
        "email": "lucas@exemplo.com",
        "senha": "senha12345",
        "telefone": "91999990000",
        "horta_id": horta_id,
        **alteracoes,
    }


def cadastrar(client, admin, horta_id, **alteracoes):
    return client.post(
        "/responsaveis",
        json=dados_responsavel(horta_id, **alteracoes),
        headers=cabecalho(admin),
    )


def quantos_com_email(db, email):
    db.expire_all()
    return db.query(Usuario).filter_by(email=email).count()


# ---------- cadastro com sucesso ----------

def test_administrador_cadastra_responsavel_na_sua_horta(client, db):
    admin, horta = admin_e_horta(db)

    resposta = cadastrar(client, admin, horta.id)

    assert resposta.status_code == 201
    corpo = resposta.json()
    assert corpo["id"] > 0
    assert corpo["nome"] == "Lucas Souza"
    assert corpo["email"] == "lucas@exemplo.com"
    assert corpo["telefone"] == "91999990000"
    assert corpo["horta_id"] == horta.id


def test_conta_criada_com_perfil_de_responsavel(client, db):
    admin, horta = admin_e_horta(db)

    corpo = cadastrar(client, admin, horta.id).json()

    assert corpo["tipo_perfil"] == PERFIL_RESPONSAVEL
    usuario = db.get(Usuario, corpo["id"])
    assert usuario.tipo_perfil == PERFIL_RESPONSAVEL
    assert usuario.ativo is True


def test_perfil_enviado_no_corpo_e_ignorado(client, db):
    admin, horta = admin_e_horta(db)

    resposta = cadastrar(client, admin, horta.id, tipo_perfil=PERFIL_ADMIN)

    assert resposta.status_code == 201
    assert resposta.json()["tipo_perfil"] == PERFIL_RESPONSAVEL


def test_resposta_nao_devolve_senha_nem_hash(client, db):
    admin, horta = admin_e_horta(db)

    corpo = cadastrar(client, admin, horta.id).json()

    assert "senha" not in corpo
    assert "senha_hash" not in corpo


def test_senha_do_responsavel_e_gravada_como_hash(client, db):
    admin, horta = admin_e_horta(db)

    corpo = cadastrar(client, admin, horta.id).json()

    usuario = db.get(Usuario, corpo["id"])
    assert usuario.senha != "senha12345"
    assert usuario.senha.startswith("$argon2id$")


def test_cadastro_sem_telefone(client, db):
    admin, horta = admin_e_horta(db)
    dados = dados_responsavel(horta.id)
    del dados["telefone"]

    resposta = client.post("/responsaveis", json=dados, headers=cabecalho(admin))

    assert resposta.status_code == 201
    assert resposta.json()["telefone"] is None


def test_email_e_normalizado(client, db):
    admin, horta = admin_e_horta(db)

    resposta = cadastrar(client, admin, horta.id, email="  Lucas@Exemplo.COM ")

    assert resposta.status_code == 201
    assert resposta.json()["email"] == "lucas@exemplo.com"


def test_responsavel_criado_consegue_entrar_e_ve_so_a_sua_horta(client, db):
    admin, horta = admin_e_horta(db, nome="Minha horta")
    criar_horta_no_banco(db, admin, nome="Outra horta do mesmo admin")
    cadastrar(client, admin, horta.id)

    login = client.post(
        "/auth/login", json={"email": "lucas@exemplo.com", "senha": "senha12345"}
    )

    assert login.status_code == 200
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    eu = client.get("/auth/eu", headers=headers).json()
    assert eu["tipo_perfil"] == PERFIL_RESPONSAVEL
    hortas = client.get("/hortas", headers=headers).json()
    assert [h["nome"] for h in hortas] == ["Minha horta"]


# ---------- a horta precisa ser do administrador ----------

def test_nao_cadastra_em_horta_de_outro_administrador(client, db):
    admin1 = criar_usuario(db, PERFIL_ADMIN, email="a1@teste.com")
    _, horta_do_2 = admin_e_horta(db, email="a2@teste.com")

    resposta = cadastrar(client, admin1, horta_do_2.id)

    assert resposta.status_code == 403
    assert resposta.json()["codigo"] == "ACESSO_NEGADO"
    assert quantos_com_email(db, "lucas@exemplo.com") == 0


def test_horta_inexistente_retorna_404(client, db):
    admin = criar_usuario(db, PERFIL_ADMIN)

    resposta = cadastrar(client, admin, 9999)

    assert resposta.status_code == 404
    assert resposta.json()["codigo"] == "NAO_ENCONTRADO"


# ---------- horta inativa ----------

def test_nao_cadastra_em_horta_inativa(client, db):
    admin, horta = admin_e_horta(db, ativo=False)

    resposta = cadastrar(client, admin, horta.id)

    assert resposta.status_code == 422
    assert resposta.json()["codigo"] == "REGRA_DE_NEGOCIO"
    assert quantos_com_email(db, "lucas@exemplo.com") == 0


def test_acesso_negado_vem_antes_de_horta_inativa(client, db):
    admin1 = criar_usuario(db, PERFIL_ADMIN, email="a1@teste.com")
    _, horta_inativa_do_2 = admin_e_horta(db, email="a2@teste.com", ativo=False)

    resposta = cadastrar(client, admin1, horta_inativa_do_2.id)

    assert resposta.status_code == 403


# ---------- e-mail duplicado ----------

def test_email_duplicado_retorna_409(client, db):
    admin, horta = admin_e_horta(db)
    cadastrar(client, admin, horta.id)

    resposta = cadastrar(client, admin, horta.id, nome="Outra Pessoa")

    assert resposta.status_code == 409
    corpo = resposta.json()
    assert corpo["codigo"] == "CONFLITO"
    assert corpo["campo"] == "email"
    assert quantos_com_email(db, "lucas@exemplo.com") == 1


def test_email_duplicado_ignora_maiusculas(client, db):
    admin, horta = admin_e_horta(db)
    cadastrar(client, admin, horta.id)

    resposta = cadastrar(client, admin, horta.id, email="LUCAS@exemplo.com")

    assert resposta.status_code == 409


def test_email_ja_usado_por_outro_perfil_retorna_409(client, db):
    admin, horta = admin_e_horta(db)

    resposta = cadastrar(client, admin, horta.id, email=admin.email)

    assert resposta.status_code == 409


# ---------- quem pode cadastrar ----------

def test_root_nao_cadastra_responsavel(client, db):
    _, horta = admin_e_horta(db)
    root = criar_usuario(db, PERFIL_ROOT)

    resposta = cadastrar(client, root, horta.id)

    assert resposta.status_code == 403
    assert quantos_com_email(db, "lucas@exemplo.com") == 0


def test_responsavel_nao_cadastra_responsavel(client, db):
    _, horta = admin_e_horta(db)
    responsavel = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)

    resposta = cadastrar(client, responsavel, horta.id)

    assert resposta.status_code == 403


def test_cadastro_sem_token(client, db):
    _, horta = admin_e_horta(db)

    resposta = client.post("/responsaveis", json=dados_responsavel(horta.id))

    assert resposta.status_code == 401


# ---------- validação dos campos ----------

def test_cadastro_valida_os_campos(client, db):
    admin, horta = admin_e_horta(db)
    invalidos = [
        {"senha": "curta"},
        {"email": "isto-nao-e-email"},
        {"nome": "A"},
    ]

    for alteracao in invalidos:
        resposta = cadastrar(client, admin, horta.id, **alteracao)
        assert resposta.status_code == 422, alteracao


def test_cadastro_exige_horta_id(client, db):
    admin, _ = admin_e_horta(db)
    dados = dados_responsavel(1)
    del dados["horta_id"]

    resposta = client.post("/responsaveis", json=dados, headers=cabecalho(admin))

    assert resposta.status_code == 422
