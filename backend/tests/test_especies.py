from datetime import date

from backend.app.modules.especies.models import Especie
from backend.app.modules.plantios.models import Plantio
from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_RESPONSAVEL, PERFIL_ROOT
from backend.tests.test_responsaveis import admin_e_horta, cabecalho, criar_usuario


def dados(**alteracoes):
    return {
        "nome_popular": "Alface",
        "nome_cientifico": "Lactuca sativa",
        "tipo": "hortalica",
        "ciclo_dias": 45,
        "necessidade_agua": "media",
        "necessidade_luz": "meia_sombra",
        "dicas_cultivo": "Prefere solo úmido.",
        **alteracoes,
    }


def criar(client, usuario, **alteracoes):
    return client.post("/especies", json=dados(**alteracoes), headers=cabecalho(usuario))


def com_plantio(db, especie, horta):
    db.add(Plantio(data_plantio=date(2026, 1, 1), quantidade=5,
                   data_prevista_colheita=date(2026, 3, 1), situacao="em andamento",
                   especie_id=especie.id, horta_id=horta.id))
    db.commit()


# ---------- cadastro ----------

def test_root_e_admin_cadastram_com_todos_os_campos(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    admin = criar_usuario(db, PERFIL_ADMIN)
    r = criar(client, root)
    assert r.status_code == 201
    corpo = r.json()
    assert corpo["ativo"] is True and corpo["necessidade_agua"] == "media"
    assert corpo["dicas_cultivo"] == "Prefere solo úmido."
    assert criar(client, admin, nome_popular="Rúcula").status_code == 201


def test_responsavel_nao_cadastra(client, db):
    admin, horta = admin_e_horta(db)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)
    assert criar(client, rep).status_code == 403


def test_nome_repetido_sem_diferenciar_maiusculas_409(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    criar(client, root)
    r = criar(client, root, nome_popular="  ALFACE ")
    assert r.status_code == 409
    assert r.json()["codigo"] == "CONFLITO" and r.json()["campo"] == "nome_popular"
    assert db.query(Especie).count() == 1


def test_validacoes_de_campos(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    for ruim in ({"ciclo_dias": 0}, {"tipo": "mineral"}, {"necessidade_agua": "muita"},
                 {"necessidade_luz": "lua"}, {"nome_popular": "A"}):
        assert criar(client, root, **ruim).status_code == 422, ruim


def test_opcionais_podem_faltar(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    corpo = dados()
    del corpo["nome_cientifico"], corpo["dicas_cultivo"]
    r = client.post("/especies", json=corpo, headers=cabecalho(root))
    assert r.status_code == 201 and r.json()["nome_cientifico"] is None


def test_sem_token_401(client, db):
    assert client.get("/especies").status_code == 401


# ---------- listar e obter ----------

def test_qualquer_perfil_lista_e_obtem(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    admin, horta = admin_e_horta(db)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)
    especie_id = criar(client, root).json()["id"]
    assert len(client.get("/especies", headers=cabecalho(rep)).json()) == 1
    assert client.get(f"/especies/{especie_id}", headers=cabecalho(rep)).status_code == 200
    assert client.get("/especies/999", headers=cabecalho(rep)).status_code == 404


def test_lista_esconde_inativas_por_padrao(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    especie_id = criar(client, root).json()["id"]
    client.patch(f"/especies/{especie_id}/inativar", headers=cabecalho(root))
    assert client.get("/especies", headers=cabecalho(root)).json() == []
    todas = client.get("/especies?incluir_inativas=true", headers=cabecalho(root)).json()
    assert len(todas) == 1 and todas[0]["ativo"] is False


# ---------- edição ----------

def test_edita_campos(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    especie_id = criar(client, root).json()["id"]
    r = client.put(f"/especies/{especie_id}", headers=cabecalho(root),
                   json={"ciclo_dias": 60, "necessidade_agua": "alta"})
    assert r.status_code == 200
    assert r.json()["ciclo_dias"] == 60 and r.json()["necessidade_agua"] == "alta"
    assert r.json()["nome_popular"] == "Alface"


def test_edicao_pode_limpar_dicas_mas_nao_campos_obrigatorios(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    especie_id = criar(client, root).json()["id"]
    r = client.put(f"/especies/{especie_id}", headers=cabecalho(root),
                   json={"dicas_cultivo": None, "ciclo_dias": None})
    assert r.json()["dicas_cultivo"] is None and r.json()["ciclo_dias"] == 45


def test_edicao_nao_pode_repetir_nome_de_outra(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    criar(client, root)
    outra = criar(client, root, nome_popular="Rúcula").json()["id"]
    r = client.put(f"/especies/{outra}", json={"nome_popular": "alface"}, headers=cabecalho(root))
    assert r.status_code == 409


def test_edicao_pode_manter_o_proprio_nome_trocando_maiusculas(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    especie_id = criar(client, root).json()["id"]
    r = client.put(f"/especies/{especie_id}", json={"nome_popular": "ALFACE"}, headers=cabecalho(root))
    assert r.status_code == 200 and r.json()["nome_popular"] == "ALFACE"


def test_responsavel_nao_edita(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    admin, horta = admin_e_horta(db)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)
    especie_id = criar(client, root).json()["id"]
    assert client.put(f"/especies/{especie_id}", json={"ciclo_dias": 9},
                      headers=cabecalho(rep)).status_code == 403


def test_edita_inexistente_404(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    assert client.put("/especies/999", json={"ciclo_dias": 9}, headers=cabecalho(root)).status_code == 404


def test_reativar_pela_edicao(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    especie_id = criar(client, root).json()["id"]
    client.patch(f"/especies/{especie_id}/inativar", headers=cabecalho(root))
    r = client.put(f"/especies/{especie_id}", json={"ativo": True}, headers=cabecalho(root))
    assert r.json()["ativo"] is True


# ---------- exclusão (RNF04) ----------

def test_exclui_especie_sem_plantio(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    especie_id = criar(client, root).json()["id"]
    assert client.delete(f"/especies/{especie_id}", headers=cabecalho(root)).status_code == 204
    assert db.query(Especie).count() == 0


def test_nao_exclui_especie_com_plantio_e_sugere_inativar(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    admin, horta = admin_e_horta(db)
    especie_id = criar(client, root).json()["id"]
    com_plantio(db, db.get(Especie, especie_id), horta)
    r = client.delete(f"/especies/{especie_id}", headers=cabecalho(root))
    assert r.status_code == 422 and r.json()["codigo"] == "REGRA_DE_NEGOCIO"
    assert "Inative" in r.json()["mensagem"]
    assert db.query(Especie).count() == 1
    assert client.patch(f"/especies/{especie_id}/inativar", headers=cabecalho(root)).status_code == 200


# ---------- frequência de irrigação (derivada de necessidade_agua) ----------

def test_resposta_traz_a_frequencia_de_cada_nivel(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    esperado = {
        "baixa": "1 vez a cada 2 dias",
        "media": "1 vez por dia",
        "alta": "2 vezes por dia (manhã e tarde)",
    }
    for i, (nivel, texto) in enumerate(esperado.items()):
        r = criar(client, root, nome_popular=f"Planta {i}", necessidade_agua=nivel)
        assert r.json()["frequencia_irrigacao"] == texto


def test_intervalo_nao_faz_mais_parte_da_especie(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    corpo = criar(client, root, intervalo_irrigacao_dias=5).json()
    assert "intervalo_irrigacao_dias" not in corpo


def test_tabela_de_frequencias():
    from backend.app.modules.especies.irrigacao import frequencia_de
    assert (frequencia_de("baixa").intervalo_dias, frequencia_de("baixa").regas_por_dia) == (2, 1)
    assert (frequencia_de("media").intervalo_dias, frequencia_de("media").regas_por_dia) == (1, 1)
    alta = frequencia_de("alta")
    assert (alta.intervalo_dias, alta.regas_por_dia, alta.turnos) == (1, 2, ("manha", "tarde"))


# ---------- busca por nome (BE-14 / RF08) ----------

def nomes(resposta):
    return [e["nome_popular"] for e in resposta.json()]


def buscar(client, usuario, termo, **extra):
    return client.get("/especies", params={"busca": termo, **extra}, headers=cabecalho(usuario))


def cadastrar_varias(client, root):
    criar(client, root, nome_popular="Alface Crespa", nome_cientifico="Lactuca sativa")
    criar(client, root, nome_popular="Rúcula", nome_cientifico="Eruca vesicaria")
    criar(client, root, nome_popular="Cheiro-verde", nome_cientifico=None)
    criar(client, root, nome_popular="Hortelã", nome_cientifico="Mentha spicata")


def test_busca_por_parte_do_nome_popular(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    cadastrar_varias(client, root)
    assert nomes(buscar(client, root, "alf")) == ["Alface Crespa"]


def test_busca_por_nome_cientifico(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    cadastrar_varias(client, root)
    assert nomes(buscar(client, root, "mentha")) == ["Hortelã"]


def test_busca_ignora_maiusculas(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    cadastrar_varias(client, root)
    assert nomes(buscar(client, root, "ALFACE")) == ["Alface Crespa"]


def test_busca_ignora_acentos_nos_dois_sentidos(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    cadastrar_varias(client, root)
    assert nomes(buscar(client, root, "rucula")) == ["Rúcula"]
    assert nomes(buscar(client, root, "HORTELÃ")) == ["Hortelã"]
    assert nomes(buscar(client, root, "hortela")) == ["Hortelã"]
    assert nomes(buscar(client, root, "Rúcula")) == ["Rúcula"]


def test_busca_sem_resultado_devolve_lista_vazia(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    cadastrar_varias(client, root)
    r = buscar(client, root, "xyz")
    assert r.status_code == 200 and r.json() == []


def test_busca_vazia_ou_so_espacos_lista_todas(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    cadastrar_varias(client, root)
    assert len(buscar(client, root, "").json()) == 4
    assert len(buscar(client, root, "   ").json()) == 4


def test_busca_nao_casa_pedaco_de_um_nome_com_pedaco_do_outro(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    criar(client, root, nome_popular="Alface", nome_cientifico="Lactuca sativa")
    assert buscar(client, root, "alface lactuca").json() == []


def test_busca_trata_porcento_e_sublinhado_como_texto(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    cadastrar_varias(client, root)
    assert buscar(client, root, "%").json() == []
    assert buscar(client, root, "_").json() == []


def test_busca_respeita_inativas(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    cadastrar_varias(client, root)
    id_alface = buscar(client, root, "alface").json()[0]["id"]
    client.patch(f"/especies/{id_alface}/inativar", headers=cabecalho(root))
    assert buscar(client, root, "alface").json() == []
    assert nomes(buscar(client, root, "alface", incluir_inativas=True)) == ["Alface Crespa"]


def test_busca_acompanha_a_edicao_do_nome(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    especie_id = criar(client, root).json()["id"]
    client.put(f"/especies/{especie_id}", json={"nome_popular": "Couve", "nome_cientifico": None},
               headers=cabecalho(root))
    assert buscar(client, root, "alface").json() == []
    assert buscar(client, root, "lactuca").json() == []
    assert nomes(buscar(client, root, "couve")) == ["Couve"]


def test_responsavel_tambem_busca(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    admin, horta = admin_e_horta(db)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)
    cadastrar_varias(client, root)
    assert nomes(buscar(client, rep, "rucula")) == ["Rúcula"]


def test_busca_sem_token_401(client, db):
    assert client.get("/especies", params={"busca": "a"}).status_code == 401


def test_busca_rapida_com_muitas_especies(client, db):
    # RNF03: resposta em até 3 segundos
    import time
    from backend.app.modules.especies.models import Especie as E
    db.add_all(
        E(nome_popular=f"Especie {i}", tipo="hortalica", ciclo_dias=30,
          necessidade_agua="media", necessidade_luz="sol_pleno")
        for i in range(2000)
    )
    db.commit()
    root = criar_usuario(db, PERFIL_ROOT)
    inicio = time.perf_counter()
    r = buscar(client, root, "especie 19")
    assert time.perf_counter() - inicio < 3
    assert r.status_code == 200 and len(r.json()) == 111


def test_nome_popular_so_com_espacos_e_recusado(client, db):
    root = criar_usuario(db, PERFIL_ROOT)
    for nome in ("  ", "     ", " a "):
        r = criar(client, root, nome_popular=nome)
        assert r.status_code == 422 and r.json()["campo"] == "nome_popular", repr(nome)
    especie_id = criar(client, root).json()["id"]
    r = client.put(f"/especies/{especie_id}", json={"nome_popular": "   "}, headers=cabecalho(root))
    assert r.status_code == 422 and r.json()["campo"] == "nome_popular"
    assert db.query(Especie).count() == 1
