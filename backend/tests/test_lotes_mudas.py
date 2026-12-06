from datetime import timedelta

from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_RESPONSAVEL, PERFIL_ROOT
from backend.app.modules.viveiro.models import LoteMudas
from backend.tests.test_plantios import HOJE, criar_especie
from backend.tests.test_responsaveis import (
    admin_e_horta,
    cabecalho,
    criar_horta_no_banco,
    criar_usuario,
)


def dia(n):
    return (HOJE + timedelta(days=n)).isoformat()


def cadastrar(client, usuario, viveiro, especie, **alteracoes):
    corpo = {"horta_id": viveiro.id, "especie_id": especie.id, "quantidade": 50,
             "data_producao": dia(-2), **alteracoes}
    return client.post("/lotes-mudas", json=corpo, headers=cabecalho(usuario))


def montar(db, **extra):
    admin, viveiro = admin_e_horta(db, tipo="viveiro", **extra)
    return admin, viveiro, criar_especie(db, nome="Alface")


# ---------- cadastro ----------

def test_cadastra_lote_com_especie_quantidade_e_data(client, db):
    admin, viveiro, especie = montar(db)
    r = cadastrar(client, admin, viveiro, especie)
    assert r.status_code == 201
    corpo = r.json()
    assert corpo["horta_id"] == viveiro.id and corpo["especie_id"] == especie.id
    assert corpo["especie_nome"] == "Alface" and corpo["horta_nome"] == viveiro.nome
    assert corpo["quantidade_produzida"] == 50
    assert corpo["data_producao"] == dia(-2)


def test_saldo_comeca_igual_a_quantidade_produzida(client, db):
    admin, viveiro, especie = montar(db)
    corpo = cadastrar(client, admin, viveiro, especie, quantidade=120).json()
    assert corpo["saldo"] == 120
    db.expire_all()
    lote = db.query(LoteMudas).one()
    assert (lote.quantidade_produzida, lote.saldo) == (120, 120)


def test_aceita_data_de_hoje(client, db):
    admin, viveiro, especie = montar(db)
    assert cadastrar(client, admin, viveiro, especie, data_producao=dia(0)).status_code == 201


# ---------- só em viveiro (RF22) ----------

def test_horta_comum_nao_recebe_lote(client, db):
    admin, horta = admin_e_horta(db, tipo="horta")
    especie = criar_especie(db, nome="Alface")
    r = cadastrar(client, admin, horta, especie)
    assert r.status_code == 422
    assert r.json()["codigo"] == "REGRA_DE_NEGOCIO" and r.json()["campo"] == "horta_id"
    assert "viveiro" in r.json()["mensagem"]
    assert db.query(LoteMudas).count() == 0


def test_viveiro_inativo_nao_recebe_lote(client, db):
    admin, viveiro, especie = montar(db, ativo=False)
    r = cadastrar(client, admin, viveiro, especie)
    assert r.status_code == 422 and r.json()["campo"] == "horta_id"


def test_espécie_inativa_ou_inexistente(client, db):
    admin, viveiro, especie = montar(db)
    inativa = criar_especie(db, nome="Velha", ativo=False)
    r = cadastrar(client, admin, viveiro, inativa)
    assert r.status_code == 422 and r.json()["campo"] == "especie_id"
    r = client.post("/lotes-mudas", headers=cabecalho(admin), json={
        "horta_id": viveiro.id, "especie_id": 9999, "quantidade": 5, "data_producao": dia(0)})
    assert r.status_code == 404 and r.json()["campo"] == "especie_id"


def test_horta_inexistente_404(client, db):
    admin, viveiro, especie = montar(db)
    r = client.post("/lotes-mudas", headers=cabecalho(admin), json={
        "horta_id": 9999, "especie_id": especie.id, "quantidade": 5, "data_producao": dia(0)})
    assert r.status_code == 404 and r.json()["campo"] == "horta_id"


# ---------- validação ----------

def test_quantidade_zero_negativa_ou_decimal_e_recusada(client, db):
    admin, viveiro, especie = montar(db)
    for q in (0, -5, 2.5):
        r = cadastrar(client, admin, viveiro, especie, quantidade=q)
        assert r.status_code == 422 and r.json()["campo"] == "quantidade", q
    assert db.query(LoteMudas).count() == 0


def test_data_invalida_e_campos_obrigatorios(client, db):
    admin, viveiro, especie = montar(db)
    r = cadastrar(client, admin, viveiro, especie, data_producao="2026-02-30")
    assert r.status_code == 422 and r.json()["campo"] == "data_producao"
    r = client.post("/lotes-mudas", json={}, headers=cabecalho(admin))
    assert {e["campo"] for e in r.json()["erros"]} == {
        "horta_id", "especie_id", "quantidade", "data_producao"}


# ---------- acesso ----------

def test_acesso_por_perfil(client, db):
    admin, viveiro, especie = montar(db)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=viveiro.id)
    root = criar_usuario(db, PERFIL_ROOT)
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    outro_viveiro = criar_horta_no_banco(db, outro, nome="Outro", tipo="viveiro")
    rep2 = criar_usuario(db, PERFIL_RESPONSAVEL, email="rep2@teste.com", horta_id=outro_viveiro.id)
    assert cadastrar(client, rep, viveiro, especie).status_code == 201
    assert cadastrar(client, root, viveiro, especie).status_code == 201
    assert cadastrar(client, outro, viveiro, especie).status_code == 403
    assert cadastrar(client, rep2, viveiro, especie).status_code == 403


def test_sem_token_401(client, db):
    assert client.post("/lotes-mudas", json={}).status_code == 401
    assert client.get("/lotes-mudas").status_code == 401


# ---------- consulta ----------

def test_lista_do_mais_recente_para_o_mais_antigo(client, db):
    admin, viveiro, especie = montar(db)
    cadastrar(client, admin, viveiro, especie, data_producao=dia(-10), quantidade=1)
    cadastrar(client, admin, viveiro, especie, data_producao=dia(-1), quantidade=2)
    cadastrar(client, admin, viveiro, especie, data_producao=dia(-5), quantidade=3)
    r = client.get("/lotes-mudas", headers=cabecalho(admin))
    assert [lote["quantidade_produzida"] for lote in r.json()] == [2, 3, 1]


def test_lista_so_o_que_o_usuario_pode_ver(client, db):
    admin, viveiro, especie = montar(db)
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    outro_viveiro = criar_horta_no_banco(db, outro, nome="Outro", tipo="viveiro")
    cadastrar(client, admin, viveiro, especie)
    cadastrar(client, outro, outro_viveiro, especie)
    root = criar_usuario(db, PERFIL_ROOT)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=viveiro.id)

    def ids(usuario):
        return {lote["horta_id"] for lote in
                client.get("/lotes-mudas", headers=cabecalho(usuario)).json()}

    assert ids(admin) == {viveiro.id} and ids(outro) == {outro_viveiro.id}
    assert ids(rep) == {viveiro.id}
    assert ids(root) == {viveiro.id, outro_viveiro.id}


def test_filtros_por_horta_e_especie(client, db):
    admin, viveiro, alface = montar(db)
    segundo = criar_horta_no_banco(db, admin, nome="Segundo", tipo="viveiro")
    couve = criar_especie(db, nome="Couve")
    cadastrar(client, admin, viveiro, alface)
    cadastrar(client, admin, viveiro, couve)
    cadastrar(client, admin, segundo, alface)

    def consultar(**params):
        return client.get("/lotes-mudas", params=params, headers=cabecalho(admin))

    assert len(consultar().json()) == 3
    assert len(consultar(horta_id=viveiro.id).json()) == 2
    assert len(consultar(especie_id=alface.id).json()) == 2
    assert len(consultar(horta_id=viveiro.id, especie_id=couve.id).json()) == 1
    assert consultar(horta_id=9999).status_code == 404


def test_filtro_por_horta_de_outro_admin_403(client, db):
    admin, viveiro, especie = montar(db)
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    r = client.get("/lotes-mudas", params={"horta_id": viveiro.id}, headers=cabecalho(outro))
    assert r.status_code == 403


def test_obter_lote_e_acesso(client, db):
    admin, viveiro, especie = montar(db)
    lote_id = cadastrar(client, admin, viveiro, especie).json()["id"]
    assert client.get(f"/lotes-mudas/{lote_id}", headers=cabecalho(admin)).status_code == 200
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    assert client.get(f"/lotes-mudas/{lote_id}", headers=cabecalho(outro)).status_code == 403
    assert client.get("/lotes-mudas/9999", headers=cabecalho(admin)).status_code == 404
