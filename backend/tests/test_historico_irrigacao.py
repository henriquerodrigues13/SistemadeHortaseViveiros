from datetime import timedelta

from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_RESPONSAVEL, PERFIL_ROOT
from backend.tests.test_irrigacoes import realizar
from backend.tests.test_plantios import HOJE, criar_especie, registrar
from backend.tests.test_responsaveis import (
    admin_e_horta,
    cabecalho,
    criar_horta_no_banco,
    criar_usuario,
)


def dia(n):
    return (HOJE - timedelta(days=n)).isoformat()


def historico(client, usuario, horta, **params):
    return client.get(f"/hortas/{horta.id}/irrigacoes", params=params, headers=cabecalho(usuario))


def montar(client, db):
    """Horta com dois plantios (alface e rúcula) e três regas realizadas."""
    admin, horta = admin_e_horta(db)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)
    alface = criar_especie(db, nome="Alface")
    rucula = criar_especie(db, nome="Rúcula")
    p1 = registrar(client, admin, alface, horta, data_plantio=dia(10), quantidade=5).json()
    p2 = registrar(client, admin, rucula, horta, data_plantio=dia(10), quantidade=5).json()
    realizar(client, admin, p1["irrigacoes"][0]["id"], data_realizada=dia(8))
    realizar(client, rep, p1["irrigacoes"][1]["id"], data_realizada=dia(5))
    realizar(client, admin, p2["irrigacoes"][0]["id"], data_realizada=dia(2))
    return admin, rep, horta, p1, p2


def test_lista_as_realizadas_com_especie_data_e_usuario(client, db):
    admin, rep, horta, p1, p2 = montar(client, db)
    r = historico(client, admin, horta)
    assert r.status_code == 200
    itens = r.json()
    assert len(itens) == 3
    recente = itens[0]
    assert recente["especie_nome"] == "Rúcula" and recente["data_realizada"] == dia(2)
    assert recente["usuario_nome"] == admin.nome and recente["usuario_id"] == admin.id
    assert recente["plantio_id"] == p2["id"]
    assert itens[1]["usuario_nome"] == rep.nome and itens[1]["especie_nome"] == "Alface"


def test_vem_da_mais_recente_para_a_mais_antiga(client, db):
    admin, rep, horta, *_ = montar(client, db)
    datas = [i["data_realizada"] for i in historico(client, admin, horta).json()]
    assert datas == [dia(2), dia(5), dia(8)]


def test_so_lista_as_realizadas(client, db):
    admin, rep, horta, p1, p2 = montar(client, db)
    total_prevista = len(p1["irrigacoes"]) + len(p2["irrigacoes"])
    assert total_prevista > 3
    assert len(historico(client, admin, horta).json()) == 3


def test_filtra_por_periodo_com_extremos_incluidos(client, db):
    admin, rep, horta, *_ = montar(client, db)
    r = historico(client, admin, horta, data_inicio=dia(5), data_fim=dia(2))
    assert [i["data_realizada"] for i in r.json()] == [dia(2), dia(5)]
    r = historico(client, admin, horta, data_inicio=dia(4))
    assert [i["data_realizada"] for i in r.json()] == [dia(2)]
    r = historico(client, admin, horta, data_fim=dia(6))
    assert [i["data_realizada"] for i in r.json()] == [dia(8)]


def test_periodo_sem_irrigacoes_devolve_lista_vazia(client, db):
    admin, rep, horta, *_ = montar(client, db)
    r = historico(client, admin, horta, data_inicio=dia(20), data_fim=dia(15))
    assert r.status_code == 200 and r.json() == []


def test_periodo_invertido_e_recusado(client, db):
    admin, rep, horta, *_ = montar(client, db)
    r = historico(client, admin, horta, data_inicio=dia(1), data_fim=dia(5))
    assert r.status_code == 422 and r.json()["campo"] == "data_inicio"


def test_data_invalida_no_periodo_indica_o_campo(client, db):
    admin, rep, horta, *_ = montar(client, db)
    r = historico(client, admin, horta, data_inicio="2026-02-30")
    assert r.status_code == 422 and r.json()["campo"] == "data_inicio"


def test_horta_sem_irrigacoes_realizadas(client, db):
    admin, horta = admin_e_horta(db)
    assert historico(client, admin, horta).json() == []


def test_so_mostra_irrigacoes_da_horta_pedida(client, db):
    admin, rep, horta, *_ = montar(client, db)
    outra = criar_horta_no_banco(db, admin, nome="Outra")
    especie = criar_especie(db, nome="Couve")
    p = registrar(client, admin, especie, outra, data_plantio=dia(3)).json()
    realizar(client, admin, p["irrigacoes"][0]["id"], data_realizada=dia(1))
    assert len(historico(client, admin, outra).json()) == 1
    assert len(historico(client, admin, horta).json()) == 3


def test_desfazer_tira_do_historico(client, db):
    admin, rep, horta, p1, _ = montar(client, db)
    client.delete(f"/irrigacoes/{p1['irrigacoes'][0]['id']}/realizar", headers=cabecalho(admin))
    assert len(historico(client, admin, horta).json()) == 2


# ---------- acesso ----------

def test_responsavel_da_horta_e_root_veem(client, db):
    admin, rep, horta, *_ = montar(client, db)
    root = criar_usuario(db, PERFIL_ROOT)
    assert len(historico(client, rep, horta).json()) == 3
    assert len(historico(client, root, horta).json()) == 3


def test_outro_admin_ou_responsavel_de_outra_horta_nao_ve(client, db):
    admin, rep, horta, *_ = montar(client, db)
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    outra_horta = criar_horta_no_banco(db, outro, nome="Outra")
    rep2 = criar_usuario(db, PERFIL_RESPONSAVEL, email="rep2@teste.com", horta_id=outra_horta.id)
    assert historico(client, outro, horta).status_code == 403
    assert historico(client, rep2, horta).status_code == 403


def test_horta_inexistente_404_e_sem_token_401(client, db):
    admin, horta = admin_e_horta(db)
    assert client.get("/hortas/9999/irrigacoes", headers=cabecalho(admin)).status_code == 404
    assert client.get(f"/hortas/{horta.id}/irrigacoes").status_code == 401
