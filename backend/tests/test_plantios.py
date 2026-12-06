from datetime import date, timedelta

from backend.app.modules.especies.models import Especie
from backend.app.modules.plantios.models import Irrigacao, Plantio
from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_RESPONSAVEL, PERFIL_ROOT
from backend.tests.test_responsaveis import (
    admin_e_horta,
    cabecalho,
    criar_horta_no_banco,
    criar_usuario,
)

HOJE = date.today()


def criar_especie(db, nome="Alface", ciclo=10, agua="media", ativo=True):
    especie = Especie(nome_popular=nome, tipo="hortalica", ciclo_dias=ciclo,
                      necessidade_agua=agua, necessidade_luz="sol_pleno", ativo=ativo)
    db.add(especie)
    db.commit()
    db.refresh(especie)
    return especie


def registrar(client, usuario, especie, horta, **alteracoes):
    corpo = {"especie_id": especie.id, "horta_id": horta.id,
             "data_plantio": HOJE.isoformat(), "quantidade": 10, **alteracoes}
    return client.post("/plantios", json=corpo, headers=cabecalho(usuario))


def cenario(db, **horta_extra):
    admin, horta = admin_e_horta(db, **horta_extra)
    return admin, horta, criar_especie(db)


# ---------- registro ----------

def test_admin_registra_plantio_e_recebe_colheita_e_cronograma(client, db):
    admin, horta, especie = cenario(db)
    r = registrar(client, admin, especie, horta)
    assert r.status_code == 201
    corpo = r.json()
    assert corpo["especie_id"] == especie.id and corpo["horta_id"] == horta.id
    assert corpo["quantidade"] == 10 and corpo["situacao"] == "em andamento"
    assert corpo["data_prevista_colheita"] == (HOJE + timedelta(days=10)).isoformat()
    assert len(corpo["irrigacoes"]) == 11  # media: todo dia, do plantio à colheita
    assert corpo["irrigacoes"][0]["data_prevista"] == HOJE.isoformat()
    assert corpo["irrigacoes"][-1]["data_prevista"] == (HOJE + timedelta(days=10)).isoformat()


def test_cronograma_e_gravado_no_banco_com_turno(client, db):
    admin, horta = admin_e_horta(db)
    especie = criar_especie(db, agua="alta", ciclo=2)
    registrar(client, admin, especie, horta)
    db.expire_all()
    assert db.query(Plantio).count() == 1
    turnos = [(i.data_prevista, i.turno) for i in db.query(Irrigacao).order_by(
        Irrigacao.data_prevista, Irrigacao.turno)]
    assert len(turnos) == 6
    assert turnos[:2] == [(HOJE, "manha"), (HOJE, "tarde")]


def test_cronograma_de_necessidade_baixa(client, db):
    admin, horta = admin_e_horta(db)
    especie = criar_especie(db, agua="baixa", ciclo=6)
    corpo = registrar(client, admin, especie, horta).json()
    assert [i["data_prevista"] for i in corpo["irrigacoes"]] == [
        (HOJE + timedelta(days=n)).isoformat() for n in (0, 2, 4, 6)]


def test_status_das_irrigacoes_no_registro(client, db):
    admin, horta, especie = cenario(db)
    antigo = (HOJE - timedelta(days=3)).isoformat()
    corpo = registrar(client, admin, especie, horta, data_plantio=antigo).json()
    status = [i["status"] for i in corpo["irrigacoes"]]
    assert status[:3] == ["atrasada"] * 3 and set(status[3:]) == {"pendente"}


def test_responsavel_registra_na_propria_horta(client, db):
    admin, horta, especie = cenario(db)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)
    assert registrar(client, rep, especie, horta).status_code == 201


def test_responsavel_nao_registra_em_outra_horta(client, db):
    admin, horta, especie = cenario(db)
    outra = criar_horta_no_banco(db, admin, nome="Outra")
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)
    assert registrar(client, rep, especie, outra).status_code == 403


def test_admin_nao_registra_na_horta_de_outro(client, db):
    admin, horta, especie = cenario(db)
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    assert registrar(client, outro, especie, horta).status_code == 403


def test_root_registra(client, db):
    admin, horta, especie = cenario(db)
    root = criar_usuario(db, PERFIL_ROOT)
    assert registrar(client, root, especie, horta).status_code == 201


def test_sem_token_401(client, db):
    assert client.post("/plantios", json={}).status_code == 401


def test_horta_ou_especie_inexistente_404(client, db):
    admin, horta, especie = cenario(db)
    r = client.post("/plantios", headers=cabecalho(admin), json={
        "especie_id": especie.id, "horta_id": 9999,
        "data_plantio": HOJE.isoformat(), "quantidade": 1})
    assert r.status_code == 404 and r.json()["campo"] == "horta_id"
    r = client.post("/plantios", headers=cabecalho(admin), json={
        "especie_id": 9999, "horta_id": horta.id,
        "data_plantio": HOJE.isoformat(), "quantidade": 1})
    assert r.status_code == 404 and r.json()["campo"] == "especie_id"


def test_horta_inativa_ou_especie_inativa_422(client, db):
    admin, horta, especie = cenario(db)
    horta_inativa = criar_horta_no_banco(db, admin, nome="Parada", ativo=False)
    r = registrar(client, admin, especie, horta_inativa)
    assert r.status_code == 422 and r.json()["campo"] == "horta_id"
    inativa = criar_especie(db, nome="Velha", ativo=False)
    r = registrar(client, admin, inativa, horta)
    assert r.status_code == 422 and r.json()["campo"] == "especie_id"


# ---------- capacidade (RF13) ----------

def test_quantidade_acima_da_capacidade_e_bloqueada_informando_a_disponivel(client, db):
    admin, horta, especie = cenario(db)  # capacidade 100
    r = registrar(client, admin, especie, horta, quantidade=101)
    assert r.status_code == 422
    corpo = r.json()
    assert corpo["codigo"] == "REGRA_DE_NEGOCIO" and corpo["campo"] == "quantidade"
    assert corpo["detalhes"]["capacidade_livre"] == 100
    assert "100" in corpo["mensagem"]
    assert db.query(Plantio).count() == 0


def test_capacidade_considera_plantios_em_andamento(client, db):
    admin, horta, especie = cenario(db)
    assert registrar(client, admin, especie, horta, quantidade=70).status_code == 201
    r = registrar(client, admin, especie, horta, quantidade=40)
    assert r.status_code == 422 and r.json()["detalhes"]["capacidade_livre"] == 30
    assert registrar(client, admin, especie, horta, quantidade=30).status_code == 201


def test_plantio_colhido_libera_capacidade(client, db):
    admin, horta, especie = cenario(db)
    registrar(client, admin, especie, horta, quantidade=100)
    db.query(Plantio).update({"situacao": "colhido"})
    db.commit()
    assert registrar(client, admin, especie, horta, quantidade=100).status_code == 201


def test_quantidade_exatamente_igual_a_capacidade_livre_passa(client, db):
    admin, horta, especie = cenario(db)
    assert registrar(client, admin, especie, horta, quantidade=100).status_code == 201


# ---------- validação (RNF08) ----------

def test_quantidade_zero_ou_negativa_indica_o_campo(client, db):
    admin, horta, especie = cenario(db)
    for q in (0, -3):
        r = registrar(client, admin, especie, horta, quantidade=q)
        assert r.status_code == 422
        assert r.json()["codigo"] == "VALIDACAO" and r.json()["campo"] == "quantidade"


def test_data_inexistente_indica_o_campo(client, db):
    admin, horta, especie = cenario(db)
    for ruim in ("2026-02-30", "2026-13-01", "ontem", ""):
        r = registrar(client, admin, especie, horta, data_plantio=ruim)
        assert r.status_code == 422, ruim
        assert r.json()["codigo"] == "VALIDACAO" and r.json()["campo"] == "data_plantio"


def test_campos_obrigatorios_faltando(client, db):
    admin, horta, especie = cenario(db)
    r = client.post("/plantios", json={}, headers=cabecalho(admin))
    campos = {e["campo"] for e in r.json()["erros"]}
    assert r.status_code == 422
    assert campos == {"especie_id", "horta_id", "data_plantio", "quantidade"}


def test_quantidade_nao_inteira_e_recusada(client, db):
    admin, horta, especie = cenario(db)
    r = registrar(client, admin, especie, horta, quantidade=2.5)
    assert r.status_code == 422 and r.json()["campo"] == "quantidade"


# ---------- consulta ----------

def test_obter_plantio_com_acesso(client, db):
    admin, horta, especie = cenario(db)
    plantio_id = registrar(client, admin, especie, horta).json()["id"]
    r = client.get(f"/plantios/{plantio_id}", headers=cabecalho(admin))
    assert r.status_code == 200 and len(r.json()["irrigacoes"]) == 11


def test_obter_plantio_de_outra_horta_403_e_inexistente_404(client, db):
    admin, horta, especie = cenario(db)
    plantio_id = registrar(client, admin, especie, horta).json()["id"]
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    assert client.get(f"/plantios/{plantio_id}", headers=cabecalho(outro)).status_code == 403
    assert client.get("/plantios/9999", headers=cabecalho(admin)).status_code == 404


def test_irrigacoes_da_resposta_vem_em_ordem_manha_depois_tarde(client, db):
    admin, horta = admin_e_horta(db)
    especie = criar_especie(db, agua="alta", ciclo=1)
    itens = registrar(client, admin, especie, horta).json()["irrigacoes"]
    assert [(i["data_prevista"], i["turno"]) for i in itens] == [
        (HOJE.isoformat(), "manha"), (HOJE.isoformat(), "tarde"),
        ((HOJE + timedelta(days=1)).isoformat(), "manha"),
        ((HOJE + timedelta(days=1)).isoformat(), "tarde")]


# ---------- BE-17: alterar e remover ----------

def alterar(client, usuario, plantio_id, **campos):
    return client.patch(f"/plantios/{plantio_id}", json=campos, headers=cabecalho(usuario))


def registrar_ok(client, usuario, especie, horta, **alteracoes):
    return registrar(client, usuario, especie, horta, **alteracoes).json()


def registrar_colheita(db, plantio_id, usuario):
    from decimal import Decimal

    from backend.app.modules.colheitas.models import Colheita
    db.add(Colheita(data=HOJE, quantidade=Decimal("2.5"), unidade="kg", destino="consumo",
                    plantio_id=plantio_id, usuario_id=usuario.id))
    db.commit()


def datas(plantio_json):
    return [(i["data_prevista"], i["turno"]) for i in plantio_json["irrigacoes"]]


def test_mudar_a_data_recalcula_colheita_e_irrigacoes(client, db):
    admin, horta, especie = cenario(db)  # ciclo 10, necessidade media
    plantio = registrar_ok(client, admin, especie, horta)
    nova = HOJE + timedelta(days=5)
    r = alterar(client, admin, plantio["id"], data_plantio=nova.isoformat())
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["data_plantio"] == nova.isoformat()
    assert corpo["data_prevista_colheita"] == (nova + timedelta(days=10)).isoformat()
    assert len(corpo["irrigacoes"]) == 11
    assert corpo["irrigacoes"][0]["data_prevista"] == nova.isoformat()
    assert corpo["irrigacoes"][-1]["data_prevista"] == (nova + timedelta(days=10)).isoformat()


def test_recalculo_grava_no_banco_sem_duplicar(client, db):
    admin, horta, especie = cenario(db)
    plantio = registrar_ok(client, admin, especie, horta)
    alterar(client, admin, plantio["id"], data_plantio=(HOJE + timedelta(days=3)).isoformat())
    db.expire_all()
    assert db.query(Irrigacao).count() == 11
    assert db.query(Plantio).one().data_prevista_colheita == HOJE + timedelta(days=13)


def test_recalculo_mantem_as_irrigacoes_ja_realizadas(client, db):
    admin, horta, especie = cenario(db)
    plantio = registrar_ok(client, admin, especie, horta)
    realizadas = db.query(Irrigacao).filter(Irrigacao.plantio_id == plantio["id"]).order_by(
        Irrigacao.data_prevista).limit(2).all()
    for i in realizadas:
        i.data_realizada = i.data_prevista
    db.commit()
    ids = {i.id for i in realizadas}

    nova = HOJE + timedelta(days=20)
    corpo = alterar(client, admin, plantio["id"], data_plantio=nova.isoformat()).json()

    por_id = {i["id"]: i for i in corpo["irrigacoes"]}
    assert ids <= set(por_id)
    assert all(por_id[i]["status"] == "realizada" for i in ids)
    assert len(corpo["irrigacoes"]) == 11 + 2  # as 2 realizadas + o cronograma novo


def test_recalculo_com_data_mais_cedo_mantem_so_o_que_vale(client, db):
    admin, horta, especie = cenario(db)
    plantio = registrar_ok(client, admin, especie, horta)
    corpo = alterar(client, admin, plantio["id"],
                    data_plantio=(HOJE - timedelta(days=2)).isoformat()).json()
    assert len(corpo["irrigacoes"]) == 11
    assert corpo["irrigacoes"][0]["data_prevista"] == (HOJE - timedelta(days=2)).isoformat()


def test_mesma_data_nao_mexe_nas_irrigacoes(client, db):
    admin, horta, especie = cenario(db)
    plantio = registrar_ok(client, admin, especie, horta)
    antes = {i.id for i in db.query(Irrigacao).all()}
    r = alterar(client, admin, plantio["id"], data_plantio=HOJE.isoformat())
    assert r.status_code == 200
    db.expire_all()
    assert {i.id for i in db.query(Irrigacao).all()} == antes


def test_mudar_so_a_quantidade_nao_recalcula(client, db):
    admin, horta, especie = cenario(db)
    plantio = registrar_ok(client, admin, especie, horta)
    antes = datas(plantio)
    r = alterar(client, admin, plantio["id"], quantidade=20)
    assert r.status_code == 200 and r.json()["quantidade"] == 20
    assert datas(r.json()) == antes


def test_data_e_quantidade_juntas(client, db):
    admin, horta, especie = cenario(db)
    plantio = registrar_ok(client, admin, especie, horta)
    nova = HOJE + timedelta(days=1)
    corpo = alterar(client, admin, plantio["id"], quantidade=15,
                    data_plantio=nova.isoformat()).json()
    assert corpo["quantidade"] == 15 and corpo["data_plantio"] == nova.isoformat()


# ---- capacidade ao mudar a quantidade ----

def test_aumentar_quantidade_acima_da_capacidade_e_bloqueado(client, db):
    admin, horta, especie = cenario(db)  # capacidade 100
    primeiro = registrar_ok(client, admin, especie, horta, quantidade=60)
    registrar_ok(client, admin, especie, horta, quantidade=30)  # sobram 10
    r = alterar(client, admin, primeiro["id"], quantidade=71)
    assert r.status_code == 422 and r.json()["campo"] == "quantidade"
    assert r.json()["detalhes"]["capacidade_livre"] == 70
    assert alterar(client, admin, primeiro["id"], quantidade=70).status_code == 200


def test_checagem_nao_conta_o_proprio_plantio_duas_vezes(client, db):
    admin, horta, especie = cenario(db)
    plantio = registrar_ok(client, admin, especie, horta, quantidade=100)
    assert alterar(client, admin, plantio["id"], quantidade=100).status_code == 200
    assert alterar(client, admin, plantio["id"], quantidade=90).status_code == 200


def test_diminuir_quantidade_libera_capacidade(client, db):
    admin, horta, especie = cenario(db)
    plantio = registrar_ok(client, admin, especie, horta, quantidade=100)
    alterar(client, admin, plantio["id"], quantidade=40)
    assert registrar(client, admin, especie, horta, quantidade=60).status_code == 201


def test_quantidade_invalida_na_alteracao(client, db):
    admin, horta, especie = cenario(db)
    plantio = registrar_ok(client, admin, especie, horta)
    for q in (0, -1):
        r = alterar(client, admin, plantio["id"], quantidade=q)
        assert r.status_code == 422 and r.json()["campo"] == "quantidade"
    r = alterar(client, admin, plantio["id"], data_plantio="2026-02-30")
    assert r.status_code == 422 and r.json()["campo"] == "data_plantio"


# ---- colheita registrada ----

def test_plantio_com_colheita_nao_tem_a_data_alterada(client, db):
    admin, horta, especie = cenario(db)
    plantio = registrar_ok(client, admin, especie, horta)
    registrar_colheita(db, plantio["id"], admin)
    r = alterar(client, admin, plantio["id"], data_plantio=(HOJE + timedelta(days=1)).isoformat())
    assert r.status_code == 422 and r.json()["campo"] == "data_plantio"
    db.expire_all()
    assert db.query(Plantio).one().data_plantio == HOJE


def test_plantio_com_colheita_nao_e_removido(client, db):
    admin, horta, especie = cenario(db)
    plantio = registrar_ok(client, admin, especie, horta)
    registrar_colheita(db, plantio["id"], admin)
    r = client.delete(f"/plantios/{plantio['id']}", headers=cabecalho(admin))
    assert r.status_code == 422 and r.json()["codigo"] == "REGRA_DE_NEGOCIO"
    assert db.query(Plantio).count() == 1


def test_plantio_com_colheita_ainda_aceita_mesma_data_e_quantidade(client, db):
    admin, horta, especie = cenario(db)
    plantio = registrar_ok(client, admin, especie, horta, quantidade=10)
    registrar_colheita(db, plantio["id"], admin)
    r = alterar(client, admin, plantio["id"], data_plantio=HOJE.isoformat(), quantidade=12)
    assert r.status_code == 200 and r.json()["quantidade"] == 12


# ---- remover ----

def test_remove_plantio_e_suas_irrigacoes(client, db):
    admin, horta, especie = cenario(db)
    plantio = registrar_ok(client, admin, especie, horta)
    r = client.delete(f"/plantios/{plantio['id']}", headers=cabecalho(admin))
    assert r.status_code == 204
    assert db.query(Plantio).count() == 0 and db.query(Irrigacao).count() == 0


def test_remover_libera_capacidade(client, db):
    admin, horta, especie = cenario(db)
    plantio = registrar_ok(client, admin, especie, horta, quantidade=100)
    client.delete(f"/plantios/{plantio['id']}", headers=cabecalho(admin))
    assert registrar(client, admin, especie, horta, quantidade=100).status_code == 201


# ---- acesso ----

def test_alterar_e_remover_respeitam_acesso(client, db):
    admin, horta, especie = cenario(db)
    plantio = registrar_ok(client, admin, especie, horta)
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    assert alterar(client, outro, plantio["id"], quantidade=5).status_code == 403
    assert client.delete(f"/plantios/{plantio['id']}", headers=cabecalho(outro)).status_code == 403
    assert alterar(client, admin, 9999, quantidade=5).status_code == 404
    assert client.delete("/plantios/9999", headers=cabecalho(admin)).status_code == 404
    assert client.patch(f"/plantios/{plantio['id']}", json={}).status_code == 401


def test_responsavel_da_horta_altera(client, db):
    admin, horta, especie = cenario(db)
    plantio = registrar_ok(client, admin, especie, horta)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)
    assert alterar(client, rep, plantio["id"], quantidade=5).status_code == 200


def test_patch_vazio_nao_muda_nada(client, db):
    admin, horta, especie = cenario(db)
    plantio = registrar_ok(client, admin, especie, horta)
    r = alterar(client, admin, plantio["id"])
    assert r.status_code == 200 and r.json()["quantidade"] == 10


def test_patch_ignora_campos_que_nao_pode_mudar(client, db):
    admin, horta, especie = cenario(db)
    outra = criar_horta_no_banco(db, admin, nome="Outra")
    plantio = registrar_ok(client, admin, especie, horta)
    alterar(client, admin, plantio["id"], horta_id=outra.id, especie_id=999, situacao="colhido")
    db.expire_all()
    p = db.query(Plantio).one()
    assert (p.horta_id, p.especie_id, p.situacao) == (horta.id, especie.id, "em andamento")
