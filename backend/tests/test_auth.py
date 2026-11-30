from backend.app.core.security import criar_token_acesso
from backend.app.modules.usuarios.models import Usuario

CADASTRO = {
    "nome": "Maria Silva",
    "email": "maria@exemplo.com",
    "senha": "senha12345",
    "telefone": "91999990000",
}


def cadastrar(client, **alteracoes):
    return client.post("/auth/cadastro", json={**CADASTRO, **alteracoes})


def logar(client, email=CADASTRO["email"], senha=CADASTRO["senha"]):
    return client.post("/auth/login", json={"email": email, "senha": senha})


def cabecalho(token):
    return {"Authorization": f"Bearer {token}"}


# ---------- POST /auth/cadastro ----------

def test_cadastro_cria_administrador(client):
    resposta = cadastrar(client)

    assert resposta.status_code == 201
    corpo = resposta.json()
    assert corpo["id"] > 0
    assert corpo["nome"] == "Maria Silva"
    assert corpo["email"] == "maria@exemplo.com"
    assert corpo["tipo_perfil"] == "adm"


def test_cadastro_nao_devolve_senha_nem_hash(client):
    corpo = cadastrar(client).json()

    assert "senha" not in corpo
    assert "senha_hash" not in corpo


def test_cadastro_sem_telefone(client):
    dados = {k: v for k, v in CADASTRO.items() if k != "telefone"}

    resposta = client.post("/auth/cadastro", json=dados)

    assert resposta.status_code == 201
    assert resposta.json()["telefone"] is None


def test_cadastro_guarda_senha_como_hash(client, db):
    cadastrar(client)

    usuario = db.query(Usuario).filter_by(email="maria@exemplo.com").one()
    assert usuario.senha != CADASTRO["senha"]
    assert usuario.senha.startswith("$argon2id$")


def test_cadastro_normaliza_email(client):
    resposta = cadastrar(client, email="  Maria@Exemplo.COM ")

    assert resposta.status_code == 201
    assert resposta.json()["email"] == "maria@exemplo.com"


def test_cadastro_email_duplicado_retorna_409(client):
    cadastrar(client)

    resposta = cadastrar(client, nome="Outra Pessoa")

    assert resposta.status_code == 409
    assert resposta.json()["campo"] == "email"


def test_cadastro_email_duplicado_ignora_maiusculas(client):
    cadastrar(client)

    resposta = cadastrar(client, email="MARIA@exemplo.com")

    assert resposta.status_code == 409


def test_cadastro_senha_curta_retorna_422(client):
    resposta = cadastrar(client, senha="curta")

    assert resposta.status_code == 422
    assert resposta.json()["erros"]


def test_cadastro_email_invalido_retorna_422(client):
    resposta = cadastrar(client, email="isto-nao-e-email")

    assert resposta.status_code == 422


def test_cadastro_ignora_tipo_perfil_enviado(client):
    resposta = cadastrar(client, tipo_perfil="responsavel")

    assert resposta.status_code == 201
    assert resposta.json()["tipo_perfil"] == "adm"


# ---------- POST /auth/login ----------

def test_login_correto_devolve_token(client):
    cadastrar(client)

    resposta = logar(client)

    assert resposta.status_code == 200
    corpo = resposta.json()
    assert corpo["token_type"] == "bearer"
    assert corpo["access_token"]


def test_login_aceita_email_com_outra_capitalizacao(client):
    cadastrar(client)

    resposta = logar(client, email="MARIA@Exemplo.com")

    assert resposta.status_code == 200


def test_login_senha_errada_retorna_401(client):
    cadastrar(client)

    resposta = logar(client, senha="senha-errada")

    assert resposta.status_code == 401


def test_login_email_inexistente_retorna_401(client):
    resposta = logar(client, email="ninguem@exemplo.com")

    assert resposta.status_code == 401


def test_login_nao_revela_se_o_email_existe(client):
    cadastrar(client)

    senha_errada = logar(client, senha="senha-errada").json()
    email_inexistente = logar(client, email="ninguem@exemplo.com").json()

    assert senha_errada["mensagem"] == email_inexistente["mensagem"]


# ---------- GET /auth/eu (rota protegida) ----------

def test_rota_protegida_sem_token_retorna_401(client):
    resposta = client.get("/auth/eu")

    assert resposta.status_code == 401


def test_rota_protegida_com_token_valido(client):
    cadastrar(client)
    token = logar(client).json()["access_token"]

    resposta = client.get("/auth/eu", headers=cabecalho(token))

    assert resposta.status_code == 200
    assert resposta.json()["email"] == "maria@exemplo.com"


def test_rota_protegida_com_token_adulterado(client):
    cadastrar(client)
    token = logar(client).json()["access_token"]

    resposta = client.get("/auth/eu", headers=cabecalho(token + "x"))

    assert resposta.status_code == 401


def test_rota_protegida_com_token_de_usuario_inexistente(client):
    token = criar_token_acesso(9999)

    resposta = client.get("/auth/eu", headers=cabecalho(token))

    assert resposta.status_code == 401


def test_rota_protegida_com_usuario_inativo(client, db):
    cadastrar(client)
    token = logar(client).json()["access_token"]
    usuario = db.query(Usuario).filter_by(email="maria@exemplo.com").one()
    usuario.ativo = False
    db.commit()

    resposta = client.get("/auth/eu", headers=cabecalho(token))

    assert resposta.status_code == 401
