from datetime import timedelta

from backend.app.modules.auditoria.models import LogAuditoria
from backend.app.modules.colheitas.models import Colheita
from backend.app.modules.plantios.models import Plantio
from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_RESPONSAVEL, PERFIL_ROOT
from backend.tests.test_plantios import HOJE, alterar, criar_especie, registrar
from backend.tests.test_responsaveis import admin_e_horta, cabecalho, criar_usuario


def colher(client, usuario, plantio_id, **alteracoes):
    corpo = {"plantio_id": plantio_id, "quantidade": 2.5, "unidade": "kg",
             "data": HOJE.isoformat(), "destino": "consumo", **alteracoes}
    return client.post("/colheitas", json=corpo, headers=cabecalho(usuario))


def montar(client, db, quantidade=10, dias_atras=3):
    admin, horta = admin_e_horta(db)
    especie = criar_especie(db, nome="Alface", ciclo=10)
    plantio = registrar(client, admin, especie, horta, quantidade=quantidade,
                        data_plantio=(HOJE - timedelta(days=dias_atras)).isoformat()).json()
    return admin, horta, especie, plantio


def situacao(db, plantio_id):
    db.expire_all()
    return db.get(Plantio, plantio_id).situacao


# ---------- registro ----------

def test_registra_colheita_com_todos_os_campos(client, db):
    admin, horta, especie, plantio = montar(client, db)
    r = colher(client, admin, plantio["id"], quantidade=2.5, unidade="kg", destino="venda")
    assert r.status_code == 201
    corpo = r.json()
    assert corpo["plantio_id"] == plantio["id"] and corpo["quantidade"] == 2.5
    assert corpo["unidade"] == "kg" and corpo["destino"] == "venda"
    assert corpo["data"] == HOJE.isoformat()
    assert corpo["usuario_id"] == admin.id and corpo["usuario_nome"] == admin.nome
    db.expire_all()
    gravada = db.query(Colheita).one()
    assert float(gravada.quantidade) == 2.5 and gravada.usuario_id == admin.id


def test_aceita_data_no_dia_do_plantio(client, db):
    admin, horta, especie, plantio = montar(client, db)
    assert colher(client, admin, plantio["id"], data=plantio["data_plantio"]).status_code == 201


def test_colheita_parcial_por_padrao(client, db):
    admin, horta, especie, plantio = montar(client, db)
    r = colher(client, admin, plantio["id"])
    assert r.json()["situacao_plantio"] == "colhido parcialmente"
    assert situacao(db, plantio["id"]) == "colhido parcialmente"


def test_colheita_final_marca_plantio_como_colhido(client, db):
    admin, horta, especie, plantio = montar(client, db)
    r = colher(client, admin, plantio["id"], encerra_plantio=True)
    assert r.json()["situacao_plantio"] == "colhido"
    assert situacao(db, plantio["id"]) == "colhido"


def test_parcial_e_depois_final(client, db):
    admin, horta, especie, plantio = montar(client, db)
    colher(client, admin, plantio["id"])
    colher(client, admin, plantio["id"], quantidade=1, encerra_plantio=True)
    assert situacao(db, plantio["id"]) == "colhido"
    assert db.query(Colheita).count() == 2


def test_plantio_colhido_nao_aceita_nova_colheita(client, db):
    admin, horta, especie, plantio = montar(client, db)
    colher(client, admin, plantio["id"], encerra_plantio=True)
    r = colher(client, admin, plantio["id"])
    assert r.status_code == 422 and r.json()["campo"] == "plantio_id"
    assert db.query(Colheita).count() == 1


def test_quantidade_decimal_e_unidades_e_destinos_validos(client, db):
    admin, horta, especie, plantio = montar(client, db)
    for unidade in ("kg", "g", "unidade", "maco", "caixa"):
        assert colher(client, admin, plantio["id"], unidade=unidade).status_code == 201
    for destino in ("consumo", "venda", "doacao", "troca", "outro"):
        assert colher(client, admin, plantio["id"], destino=destino).status_code == 201


# ---------- capacidade ----------

def test_plantio_colhido_libera_a_capacidade_da_horta(client, db):
    admin, horta, especie, plantio = montar(client, db, quantidade=100)  # capacidade 100
    assert registrar(client, admin, especie, horta, quantidade=1).status_code == 422
    colher(client, admin, plantio["id"], encerra_plantio=True)
    assert registrar(client, admin, especie, horta, quantidade=100).status_code == 201


def test_colheita_parcial_ainda_ocupa_a_capacidade(client, db):
    admin, horta, especie, plantio = montar(client, db, quantidade=100)
    colher(client, admin, plantio["id"])
    r = registrar(client, admin, especie, horta, quantidade=1)
    assert r.status_code == 422 and r.json()["detalhes"]["capacidade_livre"] == 0


def test_capacidade_livre_da_horta_apos_colheita(client, db):
    admin, horta, especie, plantio = montar(client, db, quantidade=40)
    colher(client, admin, plantio["id"], encerra_plantio=True)
    corpo = client.get(f"/hortas/{horta.id}", headers=cabecalho(admin)).json()
    assert corpo["ocupacao"] == 0 and corpo["capacidade_livre"] == 100


# ---------- validações (RF19, RF20) ----------

def test_data_anterior_ao_plantio_e_recusada_com_o_motivo(client, db):
    admin, horta, especie, plantio = montar(client, db)
    antes = (HOJE - timedelta(days=4)).isoformat()  # plantio foi há 3 dias
    r = colher(client, admin, plantio["id"], data=antes)
    assert r.status_code == 422 and r.json()["campo"] == "data"
    assert "anterior à data do plantio" in r.json()["mensagem"]
    assert plantio["data_plantio"] in r.json()["mensagem"]
    assert db.query(Colheita).count() == 0
    assert situacao(db, plantio["id"]) == "em andamento"


def test_quantidade_zero_ou_negativa_e_recusada(client, db):
    admin, horta, especie, plantio = montar(client, db)
    for q in (0, -1, -0.5):
        r = colher(client, admin, plantio["id"], quantidade=q)
        assert r.status_code == 422 and r.json()["campo"] == "quantidade", q
    assert db.query(Colheita).count() == 0
    assert situacao(db, plantio["id"]) == "em andamento"


def test_quantidade_com_mais_de_duas_casas_ou_sem_valor(client, db):
    admin, horta, especie, plantio = montar(client, db)
    assert colher(client, admin, plantio["id"], quantidade=1.234).status_code == 422
    assert colher(client, admin, plantio["id"], quantidade="muito").status_code == 422


def test_unidade_destino_e_data_invalidos_indicam_o_campo(client, db):
    admin, horta, especie, plantio = montar(client, db)
    assert colher(client, admin, plantio["id"], unidade="tonelada").json()["campo"] == "unidade"
    assert colher(client, admin, plantio["id"], destino="lixo").json()["campo"] == "destino"
    assert colher(client, admin, plantio["id"], data="2026-02-30").json()["campo"] == "data"


def test_campos_obrigatorios(client, db):
    admin, *_ = montar(client, db)
    r = client.post("/colheitas", json={}, headers=cabecalho(admin))
    assert {e["campo"] for e in r.json()["erros"]} == {
        "plantio_id", "quantidade", "unidade", "data", "destino"}


# ---------- acesso ----------

def test_acesso_por_perfil(client, db):
    admin, horta, especie, plantio = montar(client, db)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)
    root = criar_usuario(db, PERFIL_ROOT)
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    assert colher(client, rep, plantio["id"]).status_code == 201
    assert colher(client, root, plantio["id"]).status_code == 201
    assert colher(client, outro, plantio["id"]).status_code == 403


def test_plantio_inexistente_e_sem_token(client, db):
    admin, *_ = montar(client, db)
    r = colher(client, admin, 9999)
    assert r.status_code == 404 and r.json()["campo"] == "plantio_id"
    assert client.post("/colheitas", json={}).status_code == 401


# ---------- integração com as outras regras ----------

def test_colheita_registrada_trava_data_e_remocao_do_plantio(client, db):
    admin, horta, especie, plantio = montar(client, db)
    colher(client, admin, plantio["id"])
    nova = (HOJE + timedelta(days=1)).isoformat()
    assert alterar(client, admin, plantio["id"], data_plantio=nova).status_code == 422
    assert client.delete(f"/plantios/{plantio['id']}", headers=cabecalho(admin)).status_code == 422


def test_colheita_gera_registro_de_auditoria_do_plantio(client, db):
    admin, horta, especie, plantio = montar(client, db)
    colher(client, admin, plantio["id"], encerra_plantio=True)
    db.expire_all()
    log = db.query(LogAuditoria).order_by(LogAuditoria.id.desc()).first()
    assert (log.entidade_afetada, log.operacao) == ("plantio", "alterar")
    assert log.usuario_id == admin.id and log.horta_id == horta.id
    assert "em andamento → colhido" in log.detalhes and "2.5 kg" in log.detalhes


def test_cronograma_de_plantio_colhido_nao_tem_atrasadas(client, db):
    admin, horta, especie, plantio = montar(client, db)
    colher(client, admin, plantio["id"], encerra_plantio=True)
    r = client.get(f"/hortas/{horta.id}/cronograma", headers=cabecalho(admin), params={
        "data_inicio": (HOJE - timedelta(days=5)).isoformat(),
        "data_fim": (HOJE + timedelta(days=10)).isoformat()})
    assert r.json()["resumo"]["irrigacoes_atrasadas"] == 0


# ---------- listagem ----------

def test_lista_as_colheitas_do_plantio_em_ordem(client, db):
    admin, horta, especie, plantio = montar(client, db)
    colher(client, admin, plantio["id"], data=HOJE.isoformat(), quantidade=1)
    colher(client, admin, plantio["id"], data=(HOJE - timedelta(days=1)).isoformat(), quantidade=2)
    r = client.get("/colheitas", params={"plantio_id": plantio["id"]}, headers=cabecalho(admin))
    assert [c["quantidade"] for c in r.json()] == [2, 1]
    assert r.json()[0]["situacao_plantio"] == "colhido parcialmente"


def test_listagem_respeita_acesso_e_exige_plantio(client, db):
    admin, horta, especie, plantio = montar(client, db)
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    chamada = lambda u, **p: client.get("/colheitas", params=p, headers=cabecalho(u))  # noqa: E731
    assert chamada(outro, plantio_id=plantio["id"]).status_code == 403
    assert chamada(admin, plantio_id=9999).status_code == 404
    assert chamada(admin).status_code == 422
    assert client.get("/colheitas", params={"plantio_id": 1}).status_code == 401
