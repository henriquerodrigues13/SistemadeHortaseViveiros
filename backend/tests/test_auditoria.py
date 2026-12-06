from datetime import datetime, timedelta, timezone

from backend.app.modules.auditoria.models import LogAuditoria
from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_RESPONSAVEL, PERFIL_ROOT
from backend.tests.test_irrigacoes import desfazer, realizar
from backend.tests.test_plantios import HOJE, alterar, criar_especie, registrar
from backend.tests.test_responsaveis import (
    admin_e_horta,
    cabecalho,
    criar_horta_no_banco,
    criar_usuario,
)

HOJE_UTC = datetime.now(timezone.utc).date()


def logs(db):
    db.expire_all()
    return db.query(LogAuditoria).order_by(LogAuditoria.id).all()


def consultar(client, usuario, **params):
    return client.get("/auditoria", params=params, headers=cabecalho(usuario))


def montar(client, db):
    admin, horta = admin_e_horta(db)
    especie = criar_especie(db, nome="Alface", ciclo=4)
    plantio = registrar(client, admin, especie, horta, quantidade=10).json()
    return admin, horta, especie, plantio


# ---------- gravação ----------

def test_criar_plantio_grava_data_hora_e_usuario(client, db):
    admin, horta, especie, plantio = montar(client, db)
    [log] = logs(db)
    assert (log.entidade_afetada, log.operacao) == ("plantio", "criar")
    assert log.id_registro == plantio["id"] and log.horta_id == horta.id
    assert log.usuario_id == admin.id
    assert log.data_hora is not None and log.data_hora.date() == HOJE_UTC
    assert "Alface" in log.detalhes and "5 irrigações" in log.detalhes


def test_registra_o_usuario_de_quem_agiu_e_nao_so_o_admin(client, db):
    admin, horta = admin_e_horta(db)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)
    especie = criar_especie(db)
    registrar(client, rep, especie, horta)
    assert logs(db)[0].usuario_id == rep.id


def test_alterar_plantio_grava_o_que_mudou(client, db):
    admin, horta, especie, plantio = montar(client, db)
    nova = (HOJE + timedelta(days=2)).isoformat()
    alterar(client, admin, plantio["id"], quantidade=20, data_plantio=nova)
    log = logs(db)[-1]
    assert (log.entidade_afetada, log.operacao) == ("plantio", "alterar")
    assert log.id_registro == plantio["id"] and log.usuario_id == admin.id
    assert "quantidade: 10 → 20" in log.detalhes
    assert f"→ {nova}" in log.detalhes and "irrigações:" in log.detalhes


def test_alterar_sem_mudanca_real_nao_grava_log(client, db):
    admin, horta, especie, plantio = montar(client, db)
    alterar(client, admin, plantio["id"])
    alterar(client, admin, plantio["id"], quantidade=10, data_plantio=HOJE.isoformat())
    assert len(logs(db)) == 1  # só a criação


def test_remover_plantio_grava_log_e_ele_sobrevive(client, db):
    admin, horta, especie, plantio = montar(client, db)
    client.delete(f"/plantios/{plantio['id']}", headers=cabecalho(admin))
    log = logs(db)[-1]
    assert (log.entidade_afetada, log.operacao) == ("plantio", "remover")
    assert log.id_registro == plantio["id"] and log.horta_id == horta.id
    assert "5 irrigações removidas" in log.detalhes
    assert len(logs(db)) == 2


def test_registrar_e_desfazer_irrigacao_gravam_log(client, db):
    admin, horta, especie, plantio = montar(client, db)
    alvo = plantio["irrigacoes"][0]["id"]
    realizar(client, admin, alvo)
    desfazer(client, admin, alvo)
    registro, desfeito = logs(db)[-2:]
    assert (registro.entidade_afetada, registro.operacao) == ("irrigacao", "alterar")
    assert registro.id_registro == alvo and registro.horta_id == horta.id
    assert "registrada como realizada" in registro.detalhes
    assert "registro desfeito" in desfeito.detalhes and desfeito.usuario_id == admin.id


def test_operacao_recusada_nao_grava_log(client, db):
    admin, horta, especie, plantio = montar(client, db)
    antes = len(logs(db))
    registrar(client, admin, especie, horta, quantidade=999)           # capacidade
    alterar(client, admin, plantio["id"], quantidade=0)                # validação
    realizar(client, admin, plantio["irrigacoes"][0]["id"], data_realizada="2999-01-01")  # futura
    desfazer(client, admin, plantio["irrigacoes"][0]["id"])            # não registrada
    client.delete("/plantios/9999", headers=cabecalho(admin))
    assert len(logs(db)) == antes


# ---------- consulta ----------

def test_admin_consulta_os_registros_das_suas_hortas(client, db):
    admin, horta, especie, plantio = montar(client, db)
    r = consultar(client, admin)
    assert r.status_code == 200
    [item] = r.json()
    assert item["entidade"] == "plantio" and item["operacao"] == "criar"
    assert item["usuario_nome"] == admin.nome and item["usuario_id"] == admin.id
    assert item["horta_id"] == horta.id and item["data_hora"]


def test_admin_nao_ve_registros_de_outro_admin(client, db):
    admin, horta, especie, plantio = montar(client, db)
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    outra = criar_horta_no_banco(db, outro, nome="Outra")
    registrar(client, outro, especie, outra)
    assert [i["horta_id"] for i in consultar(client, admin).json()] == [horta.id]
    assert [i["horta_id"] for i in consultar(client, outro).json()] == [outra.id]


def test_root_ve_tudo(client, db):
    admin, horta, especie, plantio = montar(client, db)
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    outra = criar_horta_no_banco(db, outro, nome="Outra")
    registrar(client, outro, especie, outra)
    root = criar_usuario(db, PERFIL_ROOT)
    assert {i["horta_id"] for i in consultar(client, root).json()} == {horta.id, outra.id}


def test_responsavel_e_sem_token_nao_consultam(client, db):
    admin, horta, especie, plantio = montar(client, db)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)
    assert consultar(client, rep).status_code == 403
    assert client.get("/auditoria").status_code == 401


def test_admin_nao_filtra_por_horta_de_outro(client, db):
    admin, horta, especie, plantio = montar(client, db)
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    outra = criar_horta_no_banco(db, outro, nome="Outra")
    assert consultar(client, admin, horta_id=outra.id).status_code == 403
    assert len(consultar(client, admin, horta_id=horta.id).json()) == 1


def test_mais_recente_primeiro(client, db):
    admin, horta, especie, plantio = montar(client, db)
    alterar(client, admin, plantio["id"], quantidade=20)
    client.delete(f"/plantios/{plantio['id']}", headers=cabecalho(admin))
    operacoes = [i["operacao"] for i in consultar(client, admin).json()]
    assert operacoes == ["remover", "alterar", "criar"]


def test_filtros_entidade_operacao_e_usuario(client, db):
    admin, horta, especie, plantio = montar(client, db)
    rep = criar_usuario(db, PERFIL_RESPONSAVEL, horta_id=horta.id)
    realizar(client, rep, plantio["irrigacoes"][0]["id"])
    alterar(client, admin, plantio["id"], quantidade=20)
    so_irrigacao = consultar(client, admin, entidade="irrigacao").json()
    assert [i["entidade"] for i in so_irrigacao] == ["irrigacao"]
    assert [i["operacao"] for i in consultar(client, admin, operacao="criar").json()] == ["criar"]
    por_rep = consultar(client, admin, usuario_id=rep.id).json()
    assert len(por_rep) == 1 and por_rep[0]["usuario_nome"] == rep.nome
    assert len(consultar(client, admin, entidade="plantio", operacao="alterar").json()) == 1


def test_filtro_de_valores_invalidos_e_recusado(client, db):
    admin, *_ = montar(client, db)
    assert consultar(client, admin, entidade="usuario").status_code == 422
    assert consultar(client, admin, operacao="apagar").status_code == 422


def test_filtro_por_periodo(client, db):
    admin, horta, especie, plantio = montar(client, db)
    hoje = HOJE_UTC.isoformat()
    assert len(consultar(client, admin, data_inicio=hoje, data_fim=hoje).json()) == 1
    ontem = (HOJE_UTC - timedelta(days=1)).isoformat()
    assert consultar(client, admin, data_inicio=ontem, data_fim=ontem).json() == []
    amanha = (HOJE_UTC + timedelta(days=1)).isoformat()
    assert consultar(client, admin, data_inicio=amanha).json() == []
    assert len(consultar(client, admin, data_fim=hoje).json()) == 1


def test_periodo_invertido_e_data_invalida(client, db):
    admin, *_ = montar(client, db)
    r = consultar(client, admin, data_inicio="2026-05-02", data_fim="2026-05-01")
    assert r.status_code == 422 and r.json()["campo"] == "data_inicio"
    assert consultar(client, admin, data_inicio="2026-02-30").status_code == 422


def test_paginacao(client, db):
    admin, horta, especie, plantio = montar(client, db)
    for q in (11, 12, 13, 14):
        alterar(client, admin, plantio["id"], quantidade=q)
    todos = consultar(client, admin).json()
    assert len(todos) == 5
    assert consultar(client, admin, limite=2).json() == todos[:2]
    assert consultar(client, admin, limite=2, deslocamento=2).json() == todos[2:4]
    assert consultar(client, admin, limite=0).status_code == 422
    assert consultar(client, admin, limite=501).status_code == 422
