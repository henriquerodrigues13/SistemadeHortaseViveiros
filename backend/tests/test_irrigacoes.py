from datetime import timedelta

from backend.app.modules.plantios.models import Irrigacao
from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_RESPONSAVEL, PERFIL_ROOT
from backend.tests.test_plantios import HOJE, cenario, registrar
from backend.tests.test_responsaveis import cabecalho, criar_usuario


def plantio_antigo(client, db, dias=5):
    """Plantio feito há alguns dias, então já há irrigações vencidas."""
    admin, horta, especie = cenario(db)
    plantio = registrar(client, admin, especie, horta,
                        data_plantio=(HOJE - timedelta(days=dias)).isoformat()).json()
    return admin, horta, plantio


def realizar(client, usuario, irrigacao_id, **corpo):
    return client.post(f"/irrigacoes/{irrigacao_id}/realizar", json=corpo or None,
                       headers=cabecalho(usuario))


def desfazer(client, usuario, irrigacao_id):
    return client.delete(f"/irrigacoes/{irrigacao_id}/realizar", headers=cabecalho(usuario))


# ---------- registrar ----------

def test_registra_com_data_de_hoje_por_padrao_e_guarda_o_usuario(client, db):
    admin, horta, plantio = plantio_antigo(client, db)
    alvo = plantio["irrigacoes"][0]
    r = realizar(client, admin, alvo["id"])
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["data_realizada"] == HOJE.isoformat()
    assert corpo["usuario_id"] == admin.id and corpo["usuario_nome"] == admin.nome
    assert corpo["status"] == "realizada"
    db.expire_all()
    gravada = db.get(Irrigacao, alvo["id"])
    assert gravada.data_realizada == HOJE and gravada.usuario_id == admin.id


def test_registra_com_data_informada(client, db):
    admin, horta, plantio = plantio_antigo(client, db)
    dia = (HOJE - timedelta(days=2)).isoformat()
    r = realizar(client, admin, plantio["irrigacoes"][0]["id"], data_realizada=dia)
    assert r.status_code == 200 and r.json()["data_realizada"] == dia


def test_registra_no_proprio_dia_do_plantio_e_hoje(client, db):
    admin, horta, plantio = plantio_antigo(client, db)
    inicio = plantio["data_plantio"]
    assert realizar(client, admin, plantio["irrigacoes"][0]["id"],
                    data_realizada=inicio).status_code == 200
    assert realizar(client, admin, plantio["irrigacoes"][1]["id"],
                    data_realizada=HOJE.isoformat()).status_code == 200


def test_resposta_do_plantio_mostra_quem_irrigou(client, db):
    admin, horta, plantio = plantio_antigo(client, db)
    realizar(client, admin, plantio["irrigacoes"][0]["id"])
    corpo = client.get(f"/plantios/{plantio['id']}", headers=cabecalho(admin)).json()
    primeira = corpo["irrigacoes"][0]
    assert primeira["status"] == "realizada" and primeira["usuario_nome"] == admin.nome
    assert corpo["irrigacoes"][1]["usuario_id"] is None


def test_irrigacao_atrasada_vira_realizada(client, db):
    admin, horta, plantio = plantio_antigo(client, db)
    assert plantio["irrigacoes"][0]["status"] == "atrasada"
    assert realizar(client, admin, plantio["irrigacoes"][0]["id"]).json()["status"] == "realizada"


# ---------- não registrar de novo ----------

def test_irrigacao_ja_registrada_nao_pode_ser_registrada_de_novo(client, db):
    admin, horta, plantio = plantio_antigo(client, db)
    alvo = plantio["irrigacoes"][0]["id"]
    realizar(client, admin, alvo)
    r = realizar(client, admin, alvo)
    assert r.status_code == 409 and r.json()["codigo"] == "CONFLITO"
    db.expire_all()
    assert db.get(Irrigacao, alvo).data_realizada == HOJE


def test_segundo_registro_nao_troca_o_usuario(client, db):
    admin, horta, plantio = plantio_antigo(client, db)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)
    alvo = plantio["irrigacoes"][0]["id"]
    realizar(client, admin, alvo)
    realizar(client, rep, alvo)
    db.expire_all()
    assert db.get(Irrigacao, alvo).usuario_id == admin.id


# ---------- datas inválidas ----------

def test_data_futura_e_recusada_indicando_o_campo(client, db):
    admin, horta, plantio = plantio_antigo(client, db)
    amanha = (HOJE + timedelta(days=1)).isoformat()
    r = realizar(client, admin, plantio["irrigacoes"][0]["id"], data_realizada=amanha)
    assert r.status_code == 422 and r.json()["campo"] == "data_realizada"
    db.expire_all()
    assert db.query(Irrigacao).filter(Irrigacao.data_realizada.isnot(None)).count() == 0


def test_data_anterior_ao_plantio_e_recusada(client, db):
    admin, horta, plantio = plantio_antigo(client, db)
    antes = (HOJE - timedelta(days=6)).isoformat()  # plantio foi há 5 dias
    r = realizar(client, admin, plantio["irrigacoes"][0]["id"], data_realizada=antes)
    assert r.status_code == 422 and r.json()["campo"] == "data_realizada"
    assert plantio["data_plantio"] in r.json()["mensagem"]


def test_data_inexistente_e_recusada(client, db):
    admin, horta, plantio = plantio_antigo(client, db)
    r = realizar(client, admin, plantio["irrigacoes"][0]["id"], data_realizada="2026-02-30")
    assert r.status_code == 422 and r.json()["campo"] == "data_realizada"


# ---------- desfazer ----------

def test_desfaz_registro_feito_por_engano(client, db):
    admin, horta, plantio = plantio_antigo(client, db)
    alvo = plantio["irrigacoes"][0]["id"]
    realizar(client, admin, alvo)
    r = desfazer(client, admin, alvo)
    assert r.status_code == 200
    assert r.json()["data_realizada"] is None and r.json()["usuario_id"] is None
    assert r.json()["status"] == "atrasada"  # voltou a ser uma irrigação vencida
    assert realizar(client, admin, alvo).status_code == 200  # pode registrar de novo


def test_desfazer_irrigacao_nao_registrada_422(client, db):
    admin, horta, plantio = plantio_antigo(client, db)
    r = desfazer(client, admin, plantio["irrigacoes"][0]["id"])
    assert r.status_code == 422 and r.json()["codigo"] == "REGRA_DE_NEGOCIO"


def test_responsavel_desfaz_o_proprio_registro(client, db):
    admin, horta, plantio = plantio_antigo(client, db)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)
    alvo = plantio["irrigacoes"][0]["id"]
    realizar(client, rep, alvo)
    assert desfazer(client, rep, alvo).status_code == 200


def test_responsavel_nao_desfaz_registro_de_outro(client, db):
    admin, horta, plantio = plantio_antigo(client, db)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)
    alvo = plantio["irrigacoes"][0]["id"]
    realizar(client, admin, alvo)
    r = desfazer(client, rep, alvo)
    assert r.status_code == 403
    db.expire_all()
    assert db.get(Irrigacao, alvo).data_realizada is not None


def test_admin_e_root_desfazem_registro_de_outro(client, db):
    admin, horta, plantio = plantio_antigo(client, db)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)
    root = criar_usuario(db, PERFIL_ROOT)
    a, b = plantio["irrigacoes"][0]["id"], plantio["irrigacoes"][1]["id"]
    realizar(client, rep, a)
    realizar(client, rep, b)
    assert desfazer(client, admin, a).status_code == 200
    assert desfazer(client, root, b).status_code == 200


# ---------- acesso ----------

def test_acesso_e_erros_comuns(client, db):
    admin, horta, plantio = plantio_antigo(client, db)
    alvo = plantio["irrigacoes"][0]["id"]
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    assert realizar(client, outro, alvo).status_code == 403
    assert desfazer(client, outro, alvo).status_code == 403
    assert realizar(client, admin, 9999).status_code == 404
    assert desfazer(client, admin, 9999).status_code == 404
    assert client.post(f"/irrigacoes/{alvo}/realizar").status_code == 401
    assert client.delete(f"/irrigacoes/{alvo}/realizar").status_code == 401


def test_responsavel_de_outra_horta_nao_registra(client, db):
    admin, horta, plantio = plantio_antigo(client, db)
    from backend.tests.test_responsaveis import criar_horta_no_banco
    outra = criar_horta_no_banco(db, admin, nome="Outra")
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=outra.id)
    assert realizar(client, rep, plantio["irrigacoes"][0]["id"]).status_code == 403
