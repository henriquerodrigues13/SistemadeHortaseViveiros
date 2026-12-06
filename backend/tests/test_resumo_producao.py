from datetime import timedelta

from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_RESPONSAVEL, PERFIL_ROOT
from backend.tests.test_colheitas import colher
from backend.tests.test_plantios import HOJE, criar_especie, registrar
from backend.tests.test_responsaveis import (
    admin_e_horta,
    cabecalho,
    criar_horta_no_banco,
    criar_usuario,
)


def dia(n):
    return (HOJE - timedelta(days=n)).isoformat()


def resumo(client, usuario, **params):
    return client.get("/colheitas/resumo", params=params, headers=cabecalho(usuario))


def por_chave(resposta):
    return {(i["especie_nome"], i["unidade"]): i for i in resposta.json()}


def montar(client, db):
    """Alface (kg e maço) e rúcula (kg), colhidas em dias diferentes."""
    admin, horta = admin_e_horta(db)
    alface = criar_especie(db, nome="Alface")
    rucula = criar_especie(db, nome="Rúcula")
    p_alface = registrar(client, admin, alface, horta, data_plantio=dia(30), quantidade=10).json()
    p_rucula = registrar(client, admin, rucula, horta, data_plantio=dia(30), quantidade=10).json()
    colher(client, admin, p_alface["id"], quantidade=1.1, unidade="kg", data=dia(10))
    colher(client, admin, p_alface["id"], quantidade=2.2, unidade="kg", data=dia(5))
    colher(client, admin, p_alface["id"], quantidade=8, unidade="maco", data=dia(5))
    colher(client, admin, p_rucula["id"], quantidade=4, unidade="kg", data=dia(2))
    return admin, horta, alface, rucula


def test_total_por_especie_e_unidade(client, db):
    admin, *_ = montar(client, db)
    r = resumo(client, admin)
    assert r.status_code == 200
    dados = por_chave(r)
    assert set(dados) == {("Alface", "kg"), ("Alface", "maco"), ("Rúcula", "kg")}
    assert dados[("Alface", "kg")]["total_colhido"] == 3.3  # 1,1 + 2,2 sem erro de ponto flutuante
    assert dados[("Alface", "kg")]["quantidade_colheitas"] == 2
    assert dados[("Alface", "maco")]["total_colhido"] == 8
    assert dados[("Rúcula", "kg")]["total_colhido"] == 4
    assert dados[("Rúcula", "kg")]["especie_id"] > 0


def test_unidades_diferentes_nao_sao_somadas(client, db):
    admin, *_ = montar(client, db)
    alface = [i for i in resumo(client, admin).json() if i["especie_nome"] == "Alface"]
    assert sorted(i["unidade"] for i in alface) == ["kg", "maco"]


def test_ordenado_por_especie_e_unidade(client, db):
    admin, *_ = montar(client, db)
    ordem = [(i["especie_nome"], i["unidade"]) for i in resumo(client, admin).json()]
    assert ordem == [("Alface", "kg"), ("Alface", "maco"), ("Rúcula", "kg")]


def test_filtra_por_periodo_com_extremos_incluidos(client, db):
    admin, *_ = montar(client, db)
    dados = por_chave(resumo(client, admin, data_inicio=dia(5), data_fim=dia(5)))
    assert set(dados) == {("Alface", "kg"), ("Alface", "maco")}
    assert dados[("Alface", "kg")]["total_colhido"] == 2.2
    dados = por_chave(resumo(client, admin, data_inicio=dia(10), data_fim=dia(5)))
    assert dados[("Alface", "kg")]["total_colhido"] == 3.3 and ("Rúcula", "kg") not in dados
    dados = por_chave(resumo(client, admin, data_inicio=dia(3)))
    assert set(dados) == {("Rúcula", "kg")}
    dados = por_chave(resumo(client, admin, data_fim=dia(8)))
    assert dados[("Alface", "kg")]["total_colhido"] == 1.1


def test_periodo_sem_colheitas_devolve_lista_vazia(client, db):
    admin, *_ = montar(client, db)
    r = resumo(client, admin, data_inicio=dia(100), data_fim=dia(90))
    assert r.status_code == 200 and r.json() == []


def test_sem_colheitas_devolve_lista_vazia(client, db):
    admin, horta = admin_e_horta(db)
    assert resumo(client, admin).json() == []


def test_periodo_invertido_e_data_invalida(client, db):
    admin, *_ = montar(client, db)
    r = resumo(client, admin, data_inicio=dia(1), data_fim=dia(5))
    assert r.status_code == 422 and r.json()["campo"] == "data_inicio"
    assert resumo(client, admin, data_fim="2026-02-30").status_code == 422


# ---------- escopo ----------

def montar_outro_admin(client, db):
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    outra = criar_horta_no_banco(db, outro, nome="Outra")
    couve = criar_especie(db, nome="Couve")
    plantio = registrar(client, outro, couve, outra, data_plantio=dia(30)).json()
    colher(client, outro, plantio["id"], quantidade=9, unidade="kg", data=dia(1))
    return outro, outra


def test_admin_so_ve_as_colheitas_das_suas_hortas(client, db):
    admin, *_ = montar(client, db)
    outro, _ = montar_outro_admin(client, db)
    assert "Couve" not in {i["especie_nome"] for i in resumo(client, admin).json()}
    assert {i["especie_nome"] for i in resumo(client, outro).json()} == {"Couve"}


def test_root_ve_todas(client, db):
    admin, *_ = montar(client, db)
    montar_outro_admin(client, db)
    root = criar_usuario(db, PERFIL_ROOT)
    assert {i["especie_nome"] for i in resumo(client, root).json()} == {"Alface", "Rúcula", "Couve"}


def test_responsavel_so_ve_a_propria_horta(client, db):
    admin, horta, *_ = montar(client, db)
    montar_outro_admin(client, db)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)
    assert {i["especie_nome"] for i in resumo(client, rep).json()} == {"Alface", "Rúcula"}


def test_responsavel_sem_horta_ve_lista_vazia(client, db):
    montar(client, db)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, email="sem@teste.com")
    assert resumo(client, rep).json() == []


def test_filtro_por_horta(client, db):
    admin, horta, alface, rucula = montar(client, db)
    outra = criar_horta_no_banco(db, admin, nome="Segunda")
    p = registrar(client, admin, alface, outra, data_plantio=dia(30)).json()
    colher(client, admin, p["id"], quantidade=5, unidade="kg", data=dia(1))
    todas = por_chave(resumo(client, admin))
    assert todas[("Alface", "kg")]["total_colhido"] == 8.3
    so_segunda = por_chave(resumo(client, admin, horta_id=outra.id))
    assert set(so_segunda) == {("Alface", "kg")}
    assert so_segunda[("Alface", "kg")]["total_colhido"] == 5
    so_primeira = por_chave(resumo(client, admin, horta_id=horta.id))
    assert so_primeira[("Alface", "kg")]["total_colhido"] == 3.3


def test_filtro_por_horta_de_outro_ou_inexistente(client, db):
    admin, *_ = montar(client, db)
    _, outra = montar_outro_admin(client, db)
    assert resumo(client, admin, horta_id=outra.id).status_code == 403
    r = resumo(client, admin, horta_id=9999)
    assert r.status_code == 404 and r.json()["campo"] == "horta_id"


def test_sem_token_401(client, db):
    assert client.get("/colheitas/resumo").status_code == 401
