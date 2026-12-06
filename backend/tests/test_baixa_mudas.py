from datetime import timedelta

import pytest
from backend.app.modules.plantios.models import Plantio
from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_RESPONSAVEL
from backend.app.modules.viveiro import service as viveiro_service
from backend.app.modules.viveiro.models import LoteMudas, MovimentacaoMudas
from backend.tests.test_lotes_mudas import cadastrar
from backend.tests.test_plantios import HOJE, criar_especie, registrar
from backend.tests.test_responsaveis import (
    admin_e_horta,
    cabecalho,
    criar_horta_no_banco,
    criar_usuario,
)
from sqlalchemy.exc import IntegrityError


def dia(n):
    return (HOJE + timedelta(days=n)).isoformat()


def montar(client, db, quantidade=50):
    """Viveiro com um lote de alface e uma horta comum do mesmo administrador."""
    admin, viveiro = admin_e_horta(db, tipo="viveiro")
    horta = criar_horta_no_banco(db, admin, nome="Horta", tipo="horta")
    alface = criar_especie(db, nome="Alface", ciclo=10)
    lote = cadastrar(client, admin, viveiro, alface, quantidade=quantidade,
                     data_producao=dia(-5)).json()
    return admin, viveiro, horta, alface, lote


def saldo(db, lote_id):
    db.expire_all()
    return db.get(LoteMudas, lote_id).saldo


def doar(client, usuario, lote_id, **alteracoes):
    corpo = {"quantidade": 10, "destinatario": "Escola Municipal", **alteracoes}
    return client.post(f"/lotes-mudas/{lote_id}/doacoes", json=corpo, headers=cabecalho(usuario))


def plantar(client, usuario, horta, especie, lote_id, **alteracoes):
    return registrar(client, usuario, especie, horta, lote_mudas_id=lote_id, **alteracoes)


# ---------- doação ----------

def test_doacao_baixa_o_estoque_e_guarda_o_destinatario(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db)
    r = doar(client, admin, lote["id"], quantidade=15, destinatario="Escola Municipal")
    assert r.status_code == 201
    corpo = r.json()
    assert corpo["tipo"] == "doacao" and corpo["quantidade"] == 15
    assert corpo["destinatario"] == "Escola Municipal" and corpo["plantio_id"] is None
    assert corpo["usuario_id"] == admin.id and corpo["usuario_nome"] == admin.nome
    assert corpo["data"] == HOJE.isoformat() and corpo["saldo_apos"] == 35
    assert saldo(db, lote["id"]) == 35


def test_doacao_com_data_informada(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db)
    r = doar(client, admin, lote["id"], data=dia(-2))
    assert r.json()["data"] == dia(-2)


def test_doar_todo_o_estoque_zera_o_saldo_e_nao_deixa_passar(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db, quantidade=10)
    assert doar(client, admin, lote["id"], quantidade=10).status_code == 201
    assert saldo(db, lote["id"]) == 0
    r = doar(client, admin, lote["id"], quantidade=1)
    assert r.status_code == 422 and r.json()["detalhes"]["saldo"] == 0


# ---------- quantidade acima do estoque (RF24) ----------

def test_doacao_acima_do_estoque_e_recusada_informando_o_saldo(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db, quantidade=50)
    doar(client, admin, lote["id"], quantidade=20)
    r = doar(client, admin, lote["id"], quantidade=31)
    assert r.status_code == 422
    corpo = r.json()
    assert corpo["codigo"] == "REGRA_DE_NEGOCIO" and corpo["campo"] == "quantidade"
    assert corpo["detalhes"] == {"saldo": 30, "quantidade_informada": 31}
    assert "Saldo disponível: 30" in corpo["mensagem"]


def test_pedido_recusado_mantem_o_saldo_anterior_e_nao_grava_movimentacao(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db, quantidade=50)
    doar(client, admin, lote["id"], quantidade=20)
    doar(client, admin, lote["id"], quantidade=999)
    assert saldo(db, lote["id"]) == 30
    assert db.query(MovimentacaoMudas).count() == 1


def test_plantio_acima_do_estoque_e_recusado_e_nada_e_gravado(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db, quantidade=50)
    r = plantar(client, admin, horta, alface, lote["id"], quantidade=51)
    assert r.status_code == 422 and r.json()["campo"] == "quantidade"
    assert r.json()["detalhes"]["saldo"] == 50
    assert saldo(db, lote["id"]) == 50
    assert db.query(Plantio).count() == 0 and db.query(MovimentacaoMudas).count() == 0


def test_saldo_vai_a_zero_e_o_proximo_plantio_e_recusado(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db, quantidade=30)
    assert plantar(client, admin, horta, alface, lote["id"], quantidade=20).status_code == 201
    assert plantar(client, admin, horta, alface, lote["id"], quantidade=10).status_code == 201
    assert saldo(db, lote["id"]) == 0
    r = plantar(client, admin, horta, alface, lote["id"], quantidade=1)
    assert r.status_code == 422 and r.json()["detalhes"]["saldo"] == 0


# ---------- plantio com mudas do lote (RF23) ----------

def test_plantio_com_mudas_do_lote_baixa_o_estoque(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db, quantidade=50)
    r = plantar(client, admin, horta, alface, lote["id"], quantidade=12)
    assert r.status_code == 201
    assert saldo(db, lote["id"]) == 38
    db.expire_all()
    mov = db.query(MovimentacaoMudas).one()
    assert (mov.tipo_movimentacao, mov.quantidade) == ("plantio", 12)
    assert mov.plantio_id == r.json()["id"] and mov.lote_mudas_id == lote["id"]
    assert mov.usuario_id == admin.id and mov.data == HOJE and mov.destinatario is None


def test_plantio_sem_lote_nao_mexe_no_estoque(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db)
    assert registrar(client, admin, alface, horta, quantidade=5).status_code == 201
    assert saldo(db, lote["id"]) == 50 and db.query(MovimentacaoMudas).count() == 0


def test_lote_de_outra_especie_e_recusado(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db)
    couve = criar_especie(db, nome="Couve")
    r = plantar(client, admin, horta, couve, lote["id"], quantidade=5)
    assert r.status_code == 422 and r.json()["campo"] == "lote_mudas_id"
    assert "Alface" in r.json()["mensagem"]
    assert saldo(db, lote["id"]) == 50 and db.query(Plantio).count() == 0


def test_plantio_antes_da_producao_do_lote_e_recusado(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db)  # lote produzido há 5 dias
    r = plantar(client, admin, horta, alface, lote["id"], quantidade=5, data_plantio=dia(-6))
    assert r.status_code == 422 and r.json()["campo"] == "data_plantio"
    assert saldo(db, lote["id"]) == 50 and db.query(Plantio).count() == 0


def test_lote_inexistente_ou_de_outro_administrador(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db)
    r = plantar(client, admin, horta, alface, 9999, quantidade=5)
    assert r.status_code == 404 and r.json()["campo"] == "lote_mudas_id"
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    horta_dele = criar_horta_no_banco(db, outro, nome="Dele", tipo="horta")
    r = plantar(client, outro, horta_dele, alface, lote["id"], quantidade=5)
    assert r.status_code == 403 and saldo(db, lote["id"]) == 50


def test_capacidade_da_horta_recusada_antes_de_baixar_o_estoque(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db, quantidade=500)
    r = plantar(client, admin, horta, alface, lote["id"], quantidade=101)  # horta comporta 100
    assert r.status_code == 422 and r.json()["detalhes"]["capacidade_livre"] == 100
    assert saldo(db, lote["id"]) == 500


# ---------- o saldo nunca fica negativo (RNF11) ----------

def test_erro_no_meio_do_plantio_desfaz_a_baixa(client, db, monkeypatch):
    admin, viveiro, horta, alface, lote = montar(client, db, quantidade=50)

    def falha(*args, **kwargs):
        raise RuntimeError("erro inesperado depois da baixa")

    from backend.app.modules.plantios import service as plantios_service
    monkeypatch.setattr(plantios_service, "registrar_auditoria", falha)
    with pytest.raises(RuntimeError):
        plantar(client, admin, horta, alface, lote["id"], quantidade=12)
    db.rollback()
    assert saldo(db, lote["id"]) == 50  # o saldo anterior foi mantido
    assert db.query(Plantio).count() == 0 and db.query(MovimentacaoMudas).count() == 0


def test_baixa_direta_acima_do_saldo_e_recusada_sem_alterar(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db, quantidade=10)
    registro = db.get(LoteMudas, lote["id"])
    with pytest.raises(Exception, match="Saldo disponível: 10"):
        viveiro_service.baixar_estoque(db, registro, 11)
    assert saldo(db, lote["id"]) == 10


def test_o_proprio_banco_impede_saldo_negativo(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db, quantidade=10)
    registro = db.get(LoteMudas, lote["id"])
    registro.saldo = -1
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()
    assert saldo(db, lote["id"]) == 10


# ---------- validação e acesso da doação ----------

def test_doacao_quantidade_e_destinatario_invalidos(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db)
    for q in (0, -3, 1.5):
        r = doar(client, admin, lote["id"], quantidade=q)
        assert r.status_code == 422 and r.json()["campo"] == "quantidade", q
    for nome in ("", "A", "   "):
        r = doar(client, admin, lote["id"], destinatario=nome)
        assert r.status_code == 422 and r.json()["campo"] == "destinatario", repr(nome)
    r = client.post(f"/lotes-mudas/{lote['id']}/doacoes", json={}, headers=cabecalho(admin))
    assert {e["campo"] for e in r.json()["erros"]} == {"quantidade", "destinatario"}
    assert saldo(db, lote["id"]) == 50


def test_destinatario_e_gravado_sem_espacos_nas_pontas(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db)
    r = doar(client, admin, lote["id"], destinatario="  Igreja São José  ")
    assert r.json()["destinatario"] == "Igreja São José"


def test_doacao_com_data_anterior_a_producao(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db)
    r = doar(client, admin, lote["id"], data=dia(-6))
    assert r.status_code == 422 and r.json()["campo"] == "data"
    assert saldo(db, lote["id"]) == 50


def test_acesso_a_doacao(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=viveiro.id)
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    assert doar(client, rep, lote["id"]).status_code == 201
    assert doar(client, outro, lote["id"]).status_code == 403
    assert doar(client, admin, 9999).status_code == 404
    assert client.post(f"/lotes-mudas/{lote['id']}/doacoes", json={}).status_code == 401
    assert saldo(db, lote["id"]) == 40


# ---------- histórico por lote ----------

def historico(client, usuario, lote_id):
    return client.get(f"/lotes-mudas/{lote_id}/movimentacoes", headers=cabecalho(usuario))


def test_historico_do_lote_com_plantio_e_doacao(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db, quantidade=50)
    plantio = plantar(client, admin, horta, alface, lote["id"], quantidade=12).json()
    doar(client, admin, lote["id"], quantidade=8, destinatario="Escola")
    r = historico(client, admin, lote["id"])
    assert r.status_code == 200
    doacao, plantio_mov = r.json()  # mais recente primeiro
    assert (doacao["tipo"], doacao["quantidade"], doacao["saldo_apos"]) == ("doacao", 8, 30)
    assert doacao["destinatario"] == "Escola"
    assert (plantio_mov["tipo"], plantio_mov["quantidade"], plantio_mov["saldo_apos"]) == (
        "plantio", 12, 38)
    assert plantio_mov["plantio_id"] == plantio["id"]
    assert plantio_mov["usuario_nome"] == admin.nome


def test_historico_fica_coerente_com_o_saldo_atual(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db, quantidade=100)
    plantar(client, admin, horta, alface, lote["id"], quantidade=10)
    doar(client, admin, lote["id"], quantidade=20)
    plantar(client, admin, horta, alface, lote["id"], quantidade=5)
    itens = historico(client, admin, lote["id"]).json()
    assert [i["saldo_apos"] for i in itens] == [65, 70, 90]
    assert itens[0]["saldo_apos"] == saldo(db, lote["id"])


def test_historico_vazio_e_acesso(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db)
    assert historico(client, admin, lote["id"]).json() == []
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    assert historico(client, outro, lote["id"]).status_code == 403
    assert historico(client, admin, 9999).status_code == 404
    assert client.get(f"/lotes-mudas/{lote['id']}/movimentacoes").status_code == 401


def test_historico_so_traz_movimentacoes_do_proprio_lote(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db)
    outro_lote = cadastrar(client, admin, viveiro, alface, quantidade=20,
                           data_producao=dia(-5)).json()
    doar(client, admin, outro_lote["id"], quantidade=3)
    assert historico(client, admin, lote["id"]).json() == []
    assert len(historico(client, admin, outro_lote["id"]).json()) == 1


def test_o_lote_mostra_o_saldo_atualizado(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db)
    doar(client, admin, lote["id"], quantidade=7)
    corpo = client.get(f"/lotes-mudas/{lote['id']}", headers=cabecalho(admin)).json()
    assert corpo["saldo"] == 43 and corpo["quantidade_produzida"] == 50


def test_historico_sobrevive_a_remocao_do_plantio(client, db):
    admin, viveiro, horta, alface, lote = montar(client, db)
    plantio = plantar(client, admin, horta, alface, lote["id"], quantidade=10).json()
    client.delete(f"/plantios/{plantio['id']}", headers=cabecalho(admin))
    [item] = historico(client, admin, lote["id"]).json()
    assert item["tipo"] == "plantio" and item["plantio_id"] is None
