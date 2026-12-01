from datetime import date

from backend.app.core.security import criar_token_acesso
from backend.app.modules.especies.models import Especie
from backend.app.modules.hortas.models import Horta
from backend.app.modules.plantios.models import Plantio
from backend.app.modules.usuarios.models import (
    PERFIL_ADMIN,
    PERFIL_RESPONSAVEL,
    PERFIL_ROOT,
    Usuario,
)

EM_ANDAMENTO = "em andamento"
COLHIDO_PARCIALMENTE = "colhido parcialmente"
COLHIDO = "colhido"

NOVA_HORTA = {
    "nome": "Horta da Escola",
    "localizacao": "Rua das Flores, 100",
    "area": 25.5,
    "capacidade_plantas": 100,
    "tipo": "horta",
    "notificacao_email": True,
}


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


def criar_plantio_no_banco(db, horta, quantidade, situacao=EM_ANDAMENTO):
    especie = db.query(Especie).first()
    if especie is None:
        especie = Especie(
            nome_popular="Alface",
            tipo="hortaliça",
            ciclo_dias=45,
            intervalo_irrigacao_dias=1,
            necessidade_luz="sol pleno",
        )
        db.add(especie)
        db.commit()
        db.refresh(especie)
    plantio = Plantio(
        data_plantio=date(2026, 1, 10),
        quantidade=quantidade,
        data_prevista_colheita=date(2026, 3, 1),
        situacao=situacao,
        especie_id=especie.id,
        horta_id=horta.id,
    )
    db.add(plantio)
    db.commit()
    return plantio


def admin_e_horta(db, email="admin@teste.com", **alteracoes):
    admin = criar_usuario(db, PERFIL_ADMIN, email=email)
    horta = criar_horta_no_banco(db, admin, **alteracoes)
    return admin, horta


# ---------- POST /hortas ----------

def test_administrador_cria_horta(client, db):
    admin = criar_usuario(db, PERFIL_ADMIN)

    resposta = client.post("/hortas", json=NOVA_HORTA, headers=cabecalho(admin))

    assert resposta.status_code == 201
    corpo = resposta.json()
    assert corpo["id"] > 0
    assert corpo["nome"] == "Horta da Escola"
    assert corpo["tipo"] == "horta"
    assert corpo["ativo"] is True
    assert corpo["ocupacao"] == 0
    assert corpo["capacidade_livre"] == 100
    assert db.get(Horta, corpo["id"]).usuario_id == admin.id


def test_aceita_tipo_viveiro(client, db):
    admin = criar_usuario(db, PERFIL_ADMIN)

    resposta = client.post(
        "/hortas", json={**NOVA_HORTA, "tipo": "viveiro"}, headers=cabecalho(admin)
    )

    assert resposta.status_code == 201
    assert resposta.json()["tipo"] == "viveiro"


def test_root_nao_cria_horta(client, db):
    root = criar_usuario(db, PERFIL_ROOT)

    resposta = client.post("/hortas", json=NOVA_HORTA, headers=cabecalho(root))

    assert resposta.status_code == 403


def test_responsavel_nao_cria_horta(client, db):
    _, horta = admin_e_horta(db)
    responsavel = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)

    resposta = client.post("/hortas", json=NOVA_HORTA, headers=cabecalho(responsavel))

    assert resposta.status_code == 403


def test_criar_horta_sem_token(client):
    assert client.post("/hortas", json=NOVA_HORTA).status_code == 401


def test_criar_horta_valida_os_campos(client, db):
    admin = criar_usuario(db, PERFIL_ADMIN)
    invalidos = [
        {"area": 0},
        {"area": -5},
        {"capacidade_plantas": 0},
        {"tipo": "estufa"},
        {"nome": "A"},
    ]

    for alteracao in invalidos:
        resposta = client.post(
            "/hortas", json={**NOVA_HORTA, **alteracao}, headers=cabecalho(admin)
        )
        assert resposta.status_code == 422, alteracao


# ---------- GET /hortas (listagem) ----------

def test_administrador_lista_so_as_suas(client, db):
    admin1, _ = admin_e_horta(db, email="a1@teste.com", nome="Horta do 1")
    admin2, _ = admin_e_horta(db, email="a2@teste.com", nome="Horta do 2")

    resposta = client.get("/hortas", headers=cabecalho(admin1))

    assert resposta.status_code == 200
    assert [h["nome"] for h in resposta.json()] == ["Horta do 1"]


def test_root_lista_todas(client, db):
    admin_e_horta(db, email="a1@teste.com", nome="Horta do 1")
    admin_e_horta(db, email="a2@teste.com", nome="Horta do 2")
    root = criar_usuario(db, PERFIL_ROOT)

    resposta = client.get("/hortas", headers=cabecalho(root))

    assert {h["nome"] for h in resposta.json()} == {"Horta do 1", "Horta do 2"}


def test_responsavel_lista_so_a_sua(client, db):
    _, horta = admin_e_horta(db, email="a1@teste.com", nome="Horta do 1")
    admin_e_horta(db, email="a2@teste.com", nome="Horta do 2")
    responsavel = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)

    resposta = client.get("/hortas", headers=cabecalho(responsavel))

    assert [h["nome"] for h in resposta.json()] == ["Horta do 1"]


def test_listagem_nao_mostra_hortas_inativas(client, db):
    admin, _ = admin_e_horta(db, nome="Ativa")
    criar_horta_no_banco(db, admin, nome="Inativa", ativo=False)

    resposta = client.get("/hortas", headers=cabecalho(admin))

    assert [h["nome"] for h in resposta.json()] == ["Ativa"]


def test_listagem_mostra_ocupacao_e_capacidade_livre(client, db):
    admin, horta = admin_e_horta(db, capacidade_plantas=100)
    criar_plantio_no_banco(db, horta, 30)
    criar_plantio_no_banco(db, horta, 20)

    resposta = client.get("/hortas", headers=cabecalho(admin))

    item = resposta.json()[0]
    assert item["ocupacao"] == 50
    assert item["capacidade_livre"] == 50


def test_plantio_colhido_libera_o_espaco(client, db):
    admin, horta = admin_e_horta(db, capacidade_plantas=100)
    criar_plantio_no_banco(db, horta, 30, situacao=EM_ANDAMENTO)
    criar_plantio_no_banco(db, horta, 40, situacao=COLHIDO)

    item = client.get("/hortas", headers=cabecalho(admin)).json()[0]

    assert item["ocupacao"] == 30
    assert item["capacidade_livre"] == 70


def test_plantio_colhido_parcialmente_ainda_ocupa(client, db):
    admin, horta = admin_e_horta(db, capacidade_plantas=100)
    criar_plantio_no_banco(db, horta, 40, situacao=COLHIDO_PARCIALMENTE)

    item = client.get("/hortas", headers=cabecalho(admin)).json()[0]

    assert item["ocupacao"] == 40


def test_ocupacao_considera_so_a_propria_horta(client, db):
    admin, horta = admin_e_horta(db, nome="A")
    outra = criar_horta_no_banco(db, admin, nome="B")
    criar_plantio_no_banco(db, outra, 60)

    itens = {h["nome"]: h for h in client.get("/hortas", headers=cabecalho(admin)).json()}

    assert itens["A"]["ocupacao"] == 0
    assert itens["B"]["ocupacao"] == 60


# ---------- GET /hortas/{id} ----------

def test_dono_obtem_a_horta(client, db):
    admin, horta = admin_e_horta(db)

    resposta = client.get(f"/hortas/{horta.id}", headers=cabecalho(admin))

    assert resposta.status_code == 200
    assert resposta.json()["id"] == horta.id


def test_root_obtem_qualquer_horta(client, db):
    _, horta = admin_e_horta(db)
    root = criar_usuario(db, PERFIL_ROOT)

    assert client.get(f"/hortas/{horta.id}", headers=cabecalho(root)).status_code == 200


def test_responsavel_obtem_a_sua_horta(client, db):
    _, horta = admin_e_horta(db)
    responsavel = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)

    resposta = client.get(f"/hortas/{horta.id}", headers=cabecalho(responsavel))

    assert resposta.status_code == 200


def test_responsavel_nao_obtem_outra_horta(client, db):
    _, horta_a = admin_e_horta(db, email="a1@teste.com")
    _, horta_b = admin_e_horta(db, email="a2@teste.com")
    responsavel = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta_a.id)

    resposta = client.get(f"/hortas/{horta_b.id}", headers=cabecalho(responsavel))

    assert resposta.status_code == 403


def test_administrador_nao_obtem_horta_de_outro(client, db):
    admin1 = criar_usuario(db, PERFIL_ADMIN, email="a1@teste.com")
    _, horta_do_2 = admin_e_horta(db, email="a2@teste.com")

    resposta = client.get(f"/hortas/{horta_do_2.id}", headers=cabecalho(admin1))

    assert resposta.status_code == 403
    assert resposta.json()["codigo"] == "ACESSO_NEGADO"


def test_obter_horta_inexistente_retorna_404(client, db):
    root = criar_usuario(db, PERFIL_ROOT)

    resposta = client.get("/hortas/9999", headers=cabecalho(root))

    assert resposta.status_code == 404
    assert resposta.json()["codigo"] == "NAO_ENCONTRADO"


def test_obter_horta_sem_token(client, db):
    _, horta = admin_e_horta(db)

    assert client.get(f"/hortas/{horta.id}").status_code == 401


# ---------- PUT /hortas/{id} ----------

def test_dono_atualiza_so_os_campos_enviados(client, db):
    admin, horta = admin_e_horta(db, nome="Antigo", localizacao="Local antigo")

    resposta = client.put(
        f"/hortas/{horta.id}", json={"nome": "Novo nome"}, headers=cabecalho(admin)
    )

    assert resposta.status_code == 200
    corpo = resposta.json()
    assert corpo["nome"] == "Novo nome"
    assert corpo["localizacao"] == "Local antigo"


def test_atualizar_ignora_campos_nulos(client, db):
    admin, horta = admin_e_horta(db, nome="Original")

    resposta = client.put(
        f"/hortas/{horta.id}", json={"nome": None}, headers=cabecalho(admin)
    )

    assert resposta.status_code == 200
    assert resposta.json()["nome"] == "Original"


def test_atualizar_valida_os_campos(client, db):
    admin, horta = admin_e_horta(db)
    invalidos = [{"area": -1}, {"capacidade_plantas": 0}, {"tipo": "estufa"}]

    for alteracao in invalidos:
        resposta = client.put(
            f"/hortas/{horta.id}", json=alteracao, headers=cabecalho(admin)
        )
        assert resposta.status_code == 422, alteracao


def test_root_atualiza_qualquer_horta(client, db):
    _, horta = admin_e_horta(db)
    root = criar_usuario(db, PERFIL_ROOT)

    resposta = client.put(
        f"/hortas/{horta.id}", json={"nome": "Pelo root"}, headers=cabecalho(root)
    )

    assert resposta.status_code == 200
    assert resposta.json()["nome"] == "Pelo root"


def test_responsavel_nao_atualiza_horta(client, db):
    _, horta = admin_e_horta(db)
    responsavel = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)

    resposta = client.put(
        f"/hortas/{horta.id}", json={"nome": "Nome válido"}, headers=cabecalho(responsavel)
    )

    assert resposta.status_code == 403


def test_administrador_nao_atualiza_horta_de_outro(client, db):
    admin1 = criar_usuario(db, PERFIL_ADMIN, email="a1@teste.com")
    _, horta_do_2 = admin_e_horta(db, email="a2@teste.com")

    resposta = client.put(
        f"/hortas/{horta_do_2.id}", json={"nome": "Nome válido"}, headers=cabecalho(admin1)
    )

    assert resposta.status_code == 403


# ---------- PATCH /hortas/{id}/inativar ----------

def test_dono_inativa_a_horta(client, db):
    admin, horta = admin_e_horta(db)

    resposta = client.patch(f"/hortas/{horta.id}/inativar", headers=cabecalho(admin))

    assert resposta.status_code == 200
    assert resposta.json()["ativo"] is False
    assert client.get("/hortas", headers=cabecalho(admin)).json() == []


def test_responsavel_nao_inativa_horta(client, db):
    _, horta = admin_e_horta(db)
    responsavel = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)

    resposta = client.patch(
        f"/hortas/{horta.id}/inativar", headers=cabecalho(responsavel)
    )

    assert resposta.status_code == 403


def test_administrador_nao_inativa_horta_de_outro(client, db):
    admin1 = criar_usuario(db, PERFIL_ADMIN, email="a1@teste.com")
    _, horta_do_2 = admin_e_horta(db, email="a2@teste.com")

    resposta = client.patch(
        f"/hortas/{horta_do_2.id}/inativar", headers=cabecalho(admin1)
    )

    assert resposta.status_code == 403


# ---------- DELETE /hortas/{id} ----------

def test_exclui_horta_sem_plantios(client, db):
    admin, horta = admin_e_horta(db)
    horta_id = horta.id

    resposta = client.delete(f"/hortas/{horta_id}", headers=cabecalho(admin))

    assert resposta.status_code == 204
    db.expire_all()
    assert db.get(Horta, horta_id) is None


def test_nao_exclui_horta_com_plantio_e_sugere_inativar(client, db):
    admin, horta = admin_e_horta(db)
    criar_plantio_no_banco(db, horta, 10)

    resposta = client.delete(f"/hortas/{horta.id}", headers=cabecalho(admin))

    assert resposta.status_code == 422
    corpo = resposta.json()
    assert corpo["codigo"] == "REGRA_DE_NEGOCIO"
    assert "inative" in corpo["mensagem"].lower()
    assert db.get(Horta, horta.id) is not None


def test_plantio_ja_colhido_tambem_impede_a_exclusao(client, db):
    admin, horta = admin_e_horta(db)
    criar_plantio_no_banco(db, horta, 10, situacao=COLHIDO)

    resposta = client.delete(f"/hortas/{horta.id}", headers=cabecalho(admin))

    assert resposta.status_code == 422


def test_root_exclui_qualquer_horta_sem_plantios(client, db):
    _, horta = admin_e_horta(db)
    root = criar_usuario(db, PERFIL_ROOT)

    resposta = client.delete(f"/hortas/{horta.id}", headers=cabecalho(root))

    assert resposta.status_code == 204


def test_responsavel_nao_exclui_horta(client, db):
    _, horta = admin_e_horta(db)
    responsavel = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)

    resposta = client.delete(f"/hortas/{horta.id}", headers=cabecalho(responsavel))

    assert resposta.status_code == 403


def test_administrador_nao_exclui_horta_de_outro(client, db):
    admin1 = criar_usuario(db, PERFIL_ADMIN, email="a1@teste.com")
    _, horta_do_2 = admin_e_horta(db, email="a2@teste.com")

    resposta = client.delete(f"/hortas/{horta_do_2.id}", headers=cabecalho(admin1))

    assert resposta.status_code == 403


def test_excluir_horta_inexistente_retorna_404(client, db):
    root = criar_usuario(db, PERFIL_ROOT)

    resposta = client.delete("/hortas/9999", headers=cabecalho(root))

    assert resposta.status_code == 404
