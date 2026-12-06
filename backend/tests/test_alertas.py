from datetime import timedelta

from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_RESPONSAVEL, PERFIL_ROOT
from backend.tests.test_colheitas import colher
from backend.tests.test_irrigacoes import realizar
from backend.tests.test_plantios import HOJE, criar_especie, registrar
from backend.tests.test_responsaveis import (
    admin_e_horta,
    cabecalho,
    criar_horta_no_banco,
    criar_usuario,
)


def dia(n):
    return (HOJE + timedelta(days=n)).isoformat()


def alertas(client, usuario, **params):
    return client.get("/alertas", params=params, headers=cabecalho(usuario))


def textos(resposta, tipo=None):
    return [(a["texto"], a["data_prevista"]) for a in resposta.json()["alertas"]
            if tipo is None or a["tipo"] == tipo]


def montar(client, db, inicio=-5, ciclo=10, agua="media", nome="Alface"):
    """Plantio feito `inicio` dias a partir de hoje (negativo = no passado)."""
    admin, horta = admin_e_horta(db)
    especie = criar_especie(db, nome=nome, ciclo=ciclo, agua=agua)
    plantio = registrar(client, admin, especie, horta, data_plantio=dia(inicio)).json()
    return admin, horta, especie, plantio


# ---------- irrigações ----------

def test_alerta_de_irrigacao_atrasada_hoje_e_amanha(client, db):
    admin, *_ = montar(client, db, inicio=-3, ciclo=10)  # regas de -3 em diante
    r = alertas(client, admin)
    assert r.status_code == 200
    assert textos(r, "irrigacao") == [
        ("Atrasado há 3 dias", dia(-3)), ("Atrasado há 2 dias", dia(-2)),
        ("Atrasado há 1 dia", dia(-1)), ("Hoje", dia(0)), ("Amanhã", dia(1)),
    ]
    assert r.json()["resumo"] == {"total": 5, "atrasados": 3, "hoje": 1, "amanha": 1}


def test_irrigacao_a_mais_de_um_dia_nao_gera_alerta(client, db):
    admin, *_ = montar(client, db, inicio=0, ciclo=10)
    datas = [a["data_prevista"] for a in alertas(client, admin).json()["alertas"]]
    assert dia(2) not in datas and datas == [dia(0), dia(1)]


def test_plantio_futuro_ainda_sem_alerta(client, db):
    admin, *_ = montar(client, db, inicio=5, ciclo=10)
    assert alertas(client, admin).json() == {
        "resumo": {"total": 0, "atrasados": 0, "hoje": 0, "amanha": 0}, "alertas": []}


def test_irrigacao_registrada_some_dos_alertas(client, db):
    admin, horta, especie, plantio = montar(client, db, inicio=-2, ciclo=10)
    primeira = plantio["irrigacoes"][0]["id"]
    antes = alertas(client, admin).json()["resumo"]["total"]
    realizar(client, admin, primeira, data_realizada=dia(-2))
    depois = alertas(client, admin).json()
    assert depois["resumo"]["total"] == antes - 1
    assert primeira not in [a["irrigacao_id"] for a in depois["alertas"]]


def test_necessidade_alta_gera_alerta_de_manha_e_tarde(client, db):
    admin, *_ = montar(client, db, inicio=0, ciclo=3, agua="alta")
    hoje = [a for a in alertas(client, admin).json()["alertas"] if a["texto"] == "Hoje"]
    assert [a["turno"] for a in hoje] == ["manha", "tarde"]


# ---------- colheitas ----------

def test_alerta_de_colheita_amanha_hoje_e_atrasada(client, db):
    admin, horta = admin_e_horta(db)
    especie = criar_especie(db, nome="Alface", ciclo=10)
    registrar(client, admin, especie, horta, data_plantio=dia(-9), quantidade=1)   # colheita +1
    registrar(client, admin, especie, horta, data_plantio=dia(-10), quantidade=1)  # colheita 0
    registrar(client, admin, especie, horta, data_plantio=dia(-12), quantidade=1)  # colheita -2
    registrar(client, admin, especie, horta, data_plantio=dia(-5), quantidade=1)   # colheita +5
    colheitas = textos(alertas(client, admin), "colheita")
    assert colheitas == [("Atrasado há 2 dias", dia(-2)), ("Hoje", dia(0)), ("Amanhã", dia(1))]


def test_plantio_colhido_nao_gera_alertas(client, db):
    admin, horta, especie, plantio = montar(client, db, inicio=-12, ciclo=10)
    assert alertas(client, admin).json()["resumo"]["total"] > 0
    colher(client, admin, plantio["id"], encerra_plantio=True, data=dia(-1))
    assert alertas(client, admin).json()["alertas"] == []


def test_plantio_colhido_parcialmente_continua_com_alerta(client, db):
    admin, horta, especie, plantio = montar(client, db, inicio=-12, ciclo=10)
    colher(client, admin, plantio["id"], data=dia(-1))
    tipos = {a["tipo"] for a in alertas(client, admin).json()["alertas"]}
    assert "colheita" in tipos


# ---------- ordenação (RF17) e texto (RNF10) ----------

def test_atrasados_primeiro_o_mais_antigo_antes_e_depois_por_data(client, db):
    admin, *_ = montar(client, db, inicio=-3, ciclo=10)
    itens = alertas(client, admin).json()["alertas"]
    assert [a["urgencia"] for a in itens] == ["atrasado"] * 3 + ["hoje", "amanha"]
    assert [a["dias"] for a in itens] == [-3, -2, -1, 0, 1]


def test_mistura_de_irrigacoes_e_colheitas_respeita_a_ordem(client, db):
    admin, horta = admin_e_horta(db)
    especie = criar_especie(db, nome="Alface", ciclo=10)
    registrar(client, admin, especie, horta, data_plantio=dia(-11), quantidade=1)  # colheita -1
    registrar(client, admin, especie, horta, data_plantio=dia(0), quantidade=1)
    itens = alertas(client, admin).json()["alertas"]
    urgencias = [a["urgencia"] for a in itens]
    assert urgencias == sorted(urgencias, key={"atrasado": 0, "hoje": 1, "amanha": 2}.get)
    datas = [a["data_prevista"] for a in itens]
    assert datas == sorted(datas)
    assert itens[0]["urgencia"] == "atrasado"


def test_na_mesma_data_irrigacao_vem_antes_da_colheita(client, db):
    admin, horta = admin_e_horta(db)
    especie = criar_especie(db, nome="Alface", ciclo=10)
    registrar(client, admin, especie, horta, data_plantio=dia(-10), quantidade=1)  # colheita hoje
    hoje = [a for a in alertas(client, admin).json()["alertas"] if a["texto"] == "Hoje"]
    assert [a["tipo"] for a in hoje] == ["irrigacao", "colheita"]


def test_cada_alerta_traz_texto_urgencia_e_contexto(client, db):
    admin, horta, especie, plantio = montar(client, db, inicio=-2, ciclo=10)
    primeiro = alertas(client, admin).json()["alertas"][0]
    assert primeiro["texto"] == "Atrasado há 2 dias" and primeiro["urgencia"] == "atrasado"
    assert primeiro["especie_nome"] == "Alface" and primeiro["horta_nome"] == horta.nome
    assert primeiro["horta_id"] == horta.id and primeiro["plantio_id"] == plantio["id"]
    assert primeiro["irrigacao_id"] is not None and primeiro["turno"] == "manha"


def test_alerta_de_colheita_nao_tem_irrigacao_nem_turno(client, db):
    admin, horta = admin_e_horta(db)
    especie = criar_especie(db, nome="Alface", ciclo=10)
    registrar(client, admin, especie, horta, data_plantio=dia(-12), quantidade=1)
    colheita = [a for a in alertas(client, admin).json()["alertas"] if a["tipo"] == "colheita"][0]
    assert colheita["irrigacao_id"] is None and colheita["turno"] is None


# ---------- escopo ----------

def test_cada_perfil_ve_so_o_que_pode(client, db):
    admin, horta, especie, plantio = montar(client, db, inicio=-1, ciclo=10)
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    outra = criar_horta_no_banco(db, outro, nome="Outra")
    registrar(client, outro, especie, outra, data_plantio=dia(-1))
    root = criar_usuario(db, PERFIL_ROOT)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)
    assert {a["horta_id"] for a in alertas(client, admin).json()["alertas"]} == {horta.id}
    assert {a["horta_id"] for a in alertas(client, outro).json()["alertas"]} == {outra.id}
    assert {a["horta_id"] for a in alertas(client, rep).json()["alertas"]} == {horta.id}
    assert {a["horta_id"] for a in alertas(client, root).json()["alertas"]} == {horta.id, outra.id}


def test_responsavel_sem_horta_nao_ve_alertas(client, db):
    montar(client, db, inicio=-1)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, email="sem@teste.com")
    assert alertas(client, rep).json()["alertas"] == []


def test_filtro_por_horta_e_acesso(client, db):
    admin, horta, especie, plantio = montar(client, db, inicio=-1, ciclo=10)
    segunda = criar_horta_no_banco(db, admin, nome="Segunda")
    registrar(client, admin, especie, segunda, data_plantio=dia(-1))
    assert {a["horta_id"] for a in alertas(client, admin, horta_id=segunda.id).json()["alertas"]} \
        == {segunda.id}
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    assert alertas(client, outro, horta_id=horta.id).status_code == 403
    r = alertas(client, admin, horta_id=9999)
    assert r.status_code == 404 and r.json()["campo"] == "horta_id"


def test_horta_inativa_nao_gera_alertas(client, db):
    admin, horta, especie, plantio = montar(client, db, inicio=-2)
    assert alertas(client, admin).json()["resumo"]["total"] > 0
    client.patch(f"/hortas/{horta.id}/inativar", headers=cabecalho(admin))
    assert alertas(client, admin).json()["alertas"] == []


def test_sem_token_401_e_sem_nada_devolve_vazio(client, db):
    assert client.get("/alertas").status_code == 401
    admin, horta = admin_e_horta(db)
    assert alertas(client, admin).json()["alertas"] == []
