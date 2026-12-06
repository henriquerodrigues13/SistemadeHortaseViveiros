import time
from datetime import timedelta

from backend.app.modules.plantios.models import Irrigacao, Plantio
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
    return HOJE + timedelta(days=n)


def cronograma(client, usuario, horta, inicio, fim):
    return client.get(
        f"/hortas/{horta.id}/cronograma",
        params={"data_inicio": inicio.isoformat(), "data_fim": fim.isoformat()},
        headers=cabecalho(usuario),
    )


def montar(client, db):
    """Alface plantada há 5 dias (ciclo 10, rega diária): colheita daqui a 5 dias."""
    admin, horta = admin_e_horta(db)
    alface = criar_especie(db, nome="Alface", ciclo=10, agua="media")
    plantio = registrar(client, admin, alface, horta, data_plantio=dia(-5).isoformat()).json()
    return admin, horta, alface, plantio


def tipos(resposta, tipo):
    return [e for e in resposta.json()["eventos"] if e["tipo"] == tipo]


# ---------- o que aparece ----------

def test_mostra_plantios_irrigacoes_e_colheitas_previstas_no_periodo(client, db):
    admin, horta, _, plantio = montar(client, db)
    r = cronograma(client, admin, horta, dia(-6), dia(6))
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["horta_id"] == horta.id
    assert corpo["resumo"] == {"plantios": 1, "irrigacoes": 11,
                               "irrigacoes_atrasadas": 5, "colheitas_previstas": 1}
    plantio_ev = tipos(r, "plantio")[0]
    assert plantio_ev["data"] == dia(-5).isoformat() and plantio_ev["especie_nome"] == "Alface"
    assert plantio_ev["quantidade"] == 10 and plantio_ev["plantio_id"] == plantio["id"]
    assert tipos(r, "colheita_prevista")[0]["data"] == dia(5).isoformat()


def test_so_mostra_o_que_cai_dentro_do_periodo(client, db):
    admin, horta, *_ = montar(client, db)
    r = cronograma(client, admin, horta, dia(0), dia(2))
    assert [e["tipo"] for e in r.json()["eventos"]] == ["irrigacao"] * 3
    assert r.json()["resumo"] == {"plantios": 0, "irrigacoes": 3,
                                  "irrigacoes_atrasadas": 0, "colheitas_previstas": 0}


def test_extremos_do_periodo_sao_incluidos(client, db):
    admin, horta, *_ = montar(client, db)
    r = cronograma(client, admin, horta, dia(-5), dia(-5))
    assert [e["tipo"] for e in r.json()["eventos"]] == ["plantio", "irrigacao"]
    r = cronograma(client, admin, horta, dia(5), dia(5))
    assert [e["tipo"] for e in r.json()["eventos"]] == ["irrigacao", "colheita_prevista"]


def test_periodo_sem_nada_devolve_listas_vazias(client, db):
    admin, horta, *_ = montar(client, db)
    r = cronograma(client, admin, horta, dia(100), dia(120))
    assert r.status_code == 200 and r.json()["eventos"] == []
    assert r.json()["resumo"]["irrigacoes"] == 0


def test_eventos_em_ordem_de_data_e_de_tipo(client, db):
    admin, horta, *_ = montar(client, db)
    r = cronograma(client, admin, horta, dia(-6), dia(6))
    chaves = [(e["data"], e["tipo"]) for e in r.json()["eventos"]]
    assert chaves == sorted(chaves, key=lambda c: (c[0], ["plantio", "irrigacao",
                                                          "colheita_prevista"].index(c[1])))
    assert chaves[0] == (dia(-5).isoformat(), "plantio")


def test_necessidade_alta_mostra_manha_e_tarde(client, db):
    admin, horta = admin_e_horta(db)
    especie = criar_especie(db, nome="Tomate", ciclo=3, agua="alta")
    registrar(client, admin, especie, horta, data_plantio=dia(0).isoformat())
    r = cronograma(client, admin, horta, dia(0), dia(0))
    assert [(e["turno"]) for e in tipos(r, "irrigacao")] == ["manha", "tarde"]


# ---------- atrasadas (RF14) ----------

def test_irrigacao_vencida_sem_registro_aparece_como_atrasada(client, db):
    admin, horta, *_ = montar(client, db)
    r = cronograma(client, admin, horta, dia(-6), dia(6))
    status = {e["data"]: e["status"] for e in tipos(r, "irrigacao")}
    assert status[dia(-1).isoformat()] == "atrasada"
    assert status[dia(-5).isoformat()] == "atrasada"
    assert status[dia(0).isoformat()] == "pendente"
    assert status[dia(1).isoformat()] == "pendente"


def test_registrar_irrigacao_tira_do_atrasado(client, db):
    admin, horta, _, plantio = montar(client, db)
    primeira = plantio["irrigacoes"][0]["id"]
    realizar(client, admin, primeira, data_realizada=dia(-4).isoformat())
    r = cronograma(client, admin, horta, dia(-6), dia(6))
    assert r.json()["resumo"]["irrigacoes_atrasadas"] == 4
    feita = [e for e in tipos(r, "irrigacao") if e["irrigacao_id"] == primeira][0]
    assert feita["status"] == "realizada" and feita["usuario_nome"] == admin.nome
    assert feita["data_realizada"] == dia(-4).isoformat()


def test_plantio_colhido_nao_mostra_irrigacoes_sem_registro_nem_colheita_prevista(client, db):
    admin, horta, _, plantio = montar(client, db)
    realizar(client, admin, plantio["irrigacoes"][0]["id"], data_realizada=dia(-5).isoformat())
    db.query(Plantio).update({"situacao": "colhido"})
    db.commit()
    r = cronograma(client, admin, horta, dia(-6), dia(6))
    assert r.json()["resumo"] == {"plantios": 1, "irrigacoes": 1,
                                  "irrigacoes_atrasadas": 0, "colheitas_previstas": 0}


def test_plantio_colhido_parcialmente_continua_no_cronograma(client, db):
    admin, horta, *_ = montar(client, db)
    db.query(Plantio).update({"situacao": "colhido parcialmente"})
    db.commit()
    r = cronograma(client, admin, horta, dia(-6), dia(6))
    assert r.json()["resumo"]["colheitas_previstas"] == 1


# ---------- escopo e acesso ----------

def test_so_mostra_a_horta_pedida(client, db):
    admin, horta, *_ = montar(client, db)
    outra = criar_horta_no_banco(db, admin, nome="Outra")
    couve = criar_especie(db, nome="Couve", ciclo=4)
    registrar(client, admin, couve, outra, data_plantio=dia(0).isoformat())
    r = cronograma(client, admin, outra, dia(-6), dia(6))
    assert {e["especie_nome"] for e in r.json()["eventos"]} == {"Couve"}
    r = cronograma(client, admin, horta, dia(-6), dia(6))
    assert {e["especie_nome"] for e in r.json()["eventos"]} == {"Alface"}


def test_acesso_por_perfil(client, db):
    admin, horta, *_ = montar(client, db)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)
    root = criar_usuario(db, PERFIL_ROOT)
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    outra_horta = criar_horta_no_banco(db, outro, nome="Outra")
    rep2 = criar_usuario(db, PERFIL_RESPONSAVEL, email="rep2@teste.com", horta_id=outra_horta.id)
    assert cronograma(client, rep, horta, dia(0), dia(1)).status_code == 200
    assert cronograma(client, root, horta, dia(0), dia(1)).status_code == 200
    assert cronograma(client, outro, horta, dia(0), dia(1)).status_code == 403
    assert cronograma(client, rep2, horta, dia(0), dia(1)).status_code == 403


def test_horta_inexistente_e_sem_token(client, db):
    admin, horta, *_ = montar(client, db)
    r = client.get("/hortas/9999/cronograma", headers=cabecalho(admin),
                   params={"data_inicio": "2026-01-01", "data_fim": "2026-01-02"})
    assert r.status_code == 404
    assert client.get(f"/hortas/{horta.id}/cronograma").status_code == 401


# ---------- validação do período ----------

def test_periodo_invertido_e_recusado(client, db):
    admin, horta, *_ = montar(client, db)
    r = cronograma(client, admin, horta, dia(5), dia(0))
    assert r.status_code == 422 and r.json()["campo"] == "data_inicio"


def test_periodo_obrigatorio_e_datas_validas(client, db):
    admin, horta, *_ = montar(client, db)
    r = client.get(f"/hortas/{horta.id}/cronograma", headers=cabecalho(admin))
    assert r.status_code == 422
    assert {e["campo"] for e in r.json()["erros"]} == {"data_inicio", "data_fim"}
    r = client.get(f"/hortas/{horta.id}/cronograma", headers=cabecalho(admin),
                   params={"data_inicio": "2026-02-30", "data_fim": "2026-03-01"})
    assert r.status_code == 422 and r.json()["campo"] == "data_inicio"


# ---------- desempenho (RNF05) ----------

def test_resposta_em_ate_3_segundos_com_muitos_dados(client, db):
    admin = criar_usuario(db, PERFIL_ADMIN)
    horta = criar_horta_no_banco(db, admin, capacidade_plantas=100000)
    especie = criar_especie(db, nome="Alface", ciclo=60)
    for _ in range(200):
        plantio = Plantio(especie_id=especie.id, horta_id=horta.id, data_plantio=dia(-30),
                          quantidade=1, data_prevista_colheita=dia(30), situacao="em andamento")
        plantio.irrigacoes = [Irrigacao(data_prevista=dia(-30 + n)) for n in range(61)]
        db.add(plantio)
    db.commit()  # 200 plantios e 12.200 irrigações

    inicio = time.perf_counter()
    r = cronograma(client, admin, horta, dia(-30), dia(30))
    duracao = time.perf_counter() - inicio
    assert r.status_code == 200 and r.json()["resumo"]["irrigacoes"] == 12200
    assert duracao < 3, f"demorou {duracao:.2f}s"
