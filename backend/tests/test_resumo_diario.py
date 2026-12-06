from datetime import date, datetime, time, timedelta

import pytest
from backend.app.modules.alertas.schemas import Alerta
from backend.app.modules.notificacoes import email as envio
from backend.app.modules.notificacoes.models import EnvioEmail
from backend.app.modules.notificacoes.resumo import montar_resumo_diario
from backend.app.modules.notificacoes.service import (
    chegou_a_hora,
    executar_resumo_diario,
    hortas_para_notificar,
    obter_destinatarios,
)
from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_RESPONSAVEL
from backend.tests.test_plantios import HOJE, criar_especie, registrar
from backend.tests.test_responsaveis import criar_horta_no_banco, criar_usuario

HORA = time(7, 0)
AGORA = datetime.combine(HOJE, time(8, 0))


def dia(n):
    return (HOJE + timedelta(days=n)).isoformat()


def montar(client, db, inicio=-2, notificacao=True, com_responsavel=True, **extra):
    """Horta com plantio feito `inicio` dias atrás (regas atrasadas, de hoje e de amanhã)."""
    admin = criar_usuario(db, PERFIL_ADMIN, email="admin@teste.com")
    horta = criar_horta_no_banco(db, admin, notificacao_email=notificacao, **extra)
    rep = (criar_usuario(db, PERFIL_RESPONSAVEL, email="rep@teste.com", horta_id=horta.id)
           if com_responsavel else None)
    especie = criar_especie(db, nome="Alface", ciclo=10)
    registrar(client, admin, especie, horta, data_plantio=dia(inicio))
    return admin, horta, rep, especie


def executar(db, agora=AGORA, **kw):
    return executar_resumo_diario(db, agora=agora, hora=HORA, **kw)


def total_envios(db, status=None):
    db.expire_all()
    consulta = db.query(EnvioEmail)
    return (consulta.filter_by(status=status) if status else consulta).count()


# ---------- só hortas com notificação ligada ----------

def test_so_hortas_com_notificacao_ligada(client, db, capsys):
    montar(client, db, notificacao=False)
    assert hortas_para_notificar(db) == []
    assert executar(db) == []
    assert capsys.readouterr().out == "" and total_envios(db) == 0


def test_horta_inativa_nao_recebe(client, db):
    admin, horta, rep, _ = montar(client, db)
    horta.ativo = False
    db.commit()
    assert hortas_para_notificar(db) == []


def test_so_notifica_as_hortas_ligadas_entre_varias(client, db):
    admin, ligada, rep, especie = montar(client, db)
    desligada = criar_horta_no_banco(db, admin, nome="Desligada", notificacao_email=False)
    registrar(client, admin, especie, desligada, data_plantio=dia(-2))
    assert [h.id for h in hortas_para_notificar(db)] == [ligada.id]


# ---------- conteúdo e destinatários ----------

def test_envia_tarefas_do_dia_e_atrasados_ao_responsavel(client, db, capsys):
    admin, horta, rep, _ = montar(client, db, inicio=-2)
    [resultado] = executar(db)
    assert resultado.status == "enviado"
    assert resultado.destinatarios == ["rep@teste.com"]
    assert (resultado.tarefas_do_dia, resultado.atrasados) == (1, 2)
    saida = capsys.readouterr().out
    assert "Para:     rep@teste.com" in saida
    assert "Resumo diário - Horta Comunitária" in saida
    assert "Tarefas de hoje (1):" in saida and "Irrigar Alface (manhã)" in saida
    assert "Atrasados (2):" in saida and "Atrasado há 2 dias" in saida
    assert "Atrasado há 1 dia" in saida


def test_nao_inclui_o_que_e_so_de_amanha(client, db, capsys):
    montar(client, db, inicio=0)  # tem rega hoje e amanhã
    [resultado] = executar(db)
    assert (resultado.tarefas_do_dia, resultado.atrasados) == (1, 0)
    saida = capsys.readouterr().out
    assert "Atrasados" not in saida and "Amanhã" not in saida


def test_inclui_colheita_prevista_para_hoje(client, db, capsys):
    admin, horta, rep, especie = montar(client, db, inicio=-10)
    executar(db)
    assert "Colher Alface (colheita prevista para hoje)" in capsys.readouterr().out


def test_todos_os_responsaveis_ativos_recebem_e_inativos_nao(client, db):
    admin, horta, rep, _ = montar(client, db)
    criar_usuario(db, PERFIL_RESPONSAVEL, email="rep2@teste.com", horta_id=horta.id)
    inativo = criar_usuario(db, PERFIL_RESPONSAVEL, email="inativo@teste.com", horta_id=horta.id)
    inativo.ativo = False
    db.commit()
    assert obter_destinatarios(db, horta) == ["rep@teste.com", "rep2@teste.com"]


def test_sem_responsavel_o_resumo_vai_para_o_administrador(client, db):
    admin, horta, _, _ = montar(client, db, com_responsavel=False)
    assert obter_destinatarios(db, horta) == ["admin@teste.com"]
    assert executar(db)[0].destinatarios == ["admin@teste.com"]


def test_nao_mistura_pendencias_de_outra_horta(client, db, capsys):
    admin, horta, rep, especie = montar(client, db, inicio=0)
    outra = criar_horta_no_banco(db, admin, nome="Outra Horta", notificacao_email=True)
    couve = criar_especie(db, nome="Couve", ciclo=10)
    registrar(client, admin, couve, outra, data_plantio=dia(-3))
    resultados = {r.horta_nome: r for r in executar(db)}
    assert resultados["Outra Horta"].atrasados == 3
    assert resultados["Horta Comunitária"].atrasados == 0
    saida = capsys.readouterr().out
    assert saida.count("[E-MAIL") == 2


def test_sem_pendencias_nao_envia_nem_registra(client, db, capsys):
    montar(client, db, inicio=5)  # plantio no futuro: nada hoje nem atrasado
    [resultado] = executar(db)
    assert resultado.status == "sem_pendencias"
    assert capsys.readouterr().out == "" and total_envios(db) == 0


def test_sem_nenhum_destinatario(client, db):
    admin, horta, _, _ = montar(client, db, com_responsavel=False)
    admin.ativo = False
    db.commit()
    assert executar(db)[0].status == "sem_destinatario"
    assert total_envios(db) == 0


# ---------- hora configurada ----------

def test_antes_da_hora_nao_envia(client, db, capsys):
    montar(client, db)
    assert executar(db, agora=datetime.combine(HOJE, time(6, 59))) == []
    assert capsys.readouterr().out == "" and total_envios(db) == 0


def test_na_hora_exata_e_depois_envia(client, db):
    montar(client, db)
    assert executar(db, agora=datetime.combine(HOJE, time(7, 0)))[0].status == "enviado"


def test_forcar_ignora_a_hora(client, db):
    montar(client, db)
    madrugada = datetime.combine(HOJE, time(1, 0))
    assert executar(db, agora=madrugada, forcar=True)[0].status == "enviado"


def test_chegou_a_hora():
    assert not chegou_a_hora(datetime.combine(HOJE, time(6, 59)), HORA)
    assert chegou_a_hora(datetime.combine(HOJE, time(7, 0)), HORA)
    assert chegou_a_hora(datetime.combine(HOJE, time(23, 59)), HORA)


def test_hora_padrao_vem_da_configuracao():
    from backend.app.modules.notificacoes.service import hora_configurada
    assert hora_configurada() == time(7, 0)


def test_hora_invalida_na_configuracao_e_recusada():
    from backend.app.core.config import settings
    from pydantic import ValidationError
    with pytest.raises(ValidationError):
        settings(email_resumo_hora="7 da manhã")
    with pytest.raises(ValidationError):
        settings(email_resumo_hora="25:00")


# ---------- não enviar duas vezes no dia ----------

def test_mesmo_resumo_nao_e_enviado_duas_vezes_no_dia(client, db, capsys):
    montar(client, db)
    assert executar(db)[0].status == "enviado"
    segunda = executar(db, agora=datetime.combine(HOJE, time(15, 0)))
    assert segunda[0].status == "ja_enviado"
    assert capsys.readouterr().out.count("[E-MAIL") == 1
    assert total_envios(db, "enviado") == 1


def test_no_dia_seguinte_envia_de_novo(client, db, capsys):
    montar(client, db, inicio=-2)
    executar(db)
    amanha = datetime.combine(HOJE + timedelta(days=1), time(8, 0))
    assert executar(db, agora=amanha)[0].status == "enviado"
    assert capsys.readouterr().out.count("[E-MAIL") == 2
    assert total_envios(db, "enviado") == 2


def test_envio_de_uma_horta_nao_bloqueia_outra(client, db, capsys):
    admin, horta, rep, especie = montar(client, db)
    outra = criar_horta_no_banco(db, admin, nome="Outra", notificacao_email=True)
    registrar(client, admin, especie, outra, data_plantio=dia(-1))
    primeira = executar(db)
    assert [r.status for r in primeira] == ["enviado", "enviado"]
    assert [r.status for r in executar(db)] == ["ja_enviado", "ja_enviado"]


def test_registro_do_envio(client, db):
    admin, horta, rep, _ = montar(client, db)
    executar(db)
    db.expire_all()
    registro = db.query(EnvioEmail).one()
    assert (registro.horta_id, registro.status, registro.numero_tentativas) == (
        horta.id, "enviado", 1)
    assert registro.data_hora == AGORA


# ---------- falhas ----------

def test_falha_no_envio_e_registrada_e_tenta_de_novo(client, db, monkeypatch):
    montar(client, db)

    def quebrado(*args, **kwargs):
        raise ConnectionError("servidor fora do ar")

    monkeypatch.setattr(envio, "enviar_email", quebrado)
    assert executar(db)[0].status == "falhou"
    assert total_envios(db, "falhou") == 1 and total_envios(db, "enviado") == 0

    monkeypatch.undo()
    segunda = executar(db, agora=datetime.combine(HOJE, time(8, 30)))
    assert segunda[0].status == "enviado"
    db.expire_all()
    ultimo = db.query(EnvioEmail).order_by(EnvioEmail.id.desc()).first()
    assert (ultimo.status, ultimo.numero_tentativas) == ("enviado", 2)


def quebrar_o_envio(monkeypatch, mensagem="servidor fora do ar"):
    def quebrado(*args, **kwargs):
        raise ConnectionError(mensagem)

    monkeypatch.setattr(envio, "enviar_email", quebrado)


def em(minutos):
    return datetime.combine(HOJE, time(8, 0)) + timedelta(minutes=minutos)


# ---------- reenvio (BE-26 / RNF09) ----------

def test_nova_tentativa_so_depois_de_15_minutos(client, db, monkeypatch):
    montar(client, db)
    quebrar_o_envio(monkeypatch)
    primeira = executar(db, agora=em(0))[0]
    assert primeira.status == "falhou" and primeira.tentativas == 1
    assert primeira.proxima_tentativa == em(15)

    cedo = executar(db, agora=em(14))[0]
    assert cedo.status == "aguardando_reenvio" and cedo.proxima_tentativa == em(15)
    assert total_envios(db, "falhou") == 1  # não tentou de novo

    segunda = executar(db, agora=em(15))[0]
    assert segunda.status == "falhou" and segunda.tentativas == 2
    assert segunda.proxima_tentativa == em(30)


def test_tentativa_que_da_certo_encerra_o_reenvio(client, db, monkeypatch, capsys):
    montar(client, db)
    quebrar_o_envio(monkeypatch)
    executar(db, agora=em(0))
    monkeypatch.undo()
    certa = executar(db, agora=em(15))[0]
    assert certa.status == "enviado" and certa.tentativas == 2
    assert capsys.readouterr().out.count("[E-MAIL") == 1
    assert executar(db, agora=em(60))[0].status == "ja_enviado"
    db.expire_all()
    ultimo = db.query(EnvioEmail).order_by(EnvioEmail.id.desc()).first()
    assert (ultimo.status, ultimo.numero_tentativas, ultimo.erro) == ("enviado", 2, None)


def test_ate_3_tentativas_e_a_falha_final_fica_registrada_com_o_erro(client, db, monkeypatch):
    montar(client, db)
    quebrar_o_envio(monkeypatch, "senha SMTP recusada")
    resultados = [executar(db, agora=em(15 * n))[0] for n in range(3)]
    assert [r.status for r in resultados] == ["falhou", "falhou", "falha_definitiva"]
    assert [r.tentativas for r in resultados] == [1, 2, 3]
    assert resultados[2].proxima_tentativa is None
    assert resultados[2].erro == "ConnectionError: senha SMTP recusada"

    db.expire_all()
    registros = db.query(EnvioEmail).order_by(EnvioEmail.id).all()
    assert [(r.status, r.numero_tentativas) for r in registros] == [
        ("falhou", 1), ("falhou", 2), ("falha_definitiva", 3)]
    assert all(r.erro == "ConnectionError: senha SMTP recusada" for r in registros)
    assert registros[0].data_hora == em(0) and registros[2].data_hora == em(30)


def test_depois_da_falha_final_nao_tenta_mais_no_dia(client, db, monkeypatch):
    montar(client, db)
    quebrar_o_envio(monkeypatch)
    for n in range(3):
        executar(db, agora=em(15 * n))
    depois = [executar(db, agora=em(60 + 15 * n))[0].status for n in range(3)]
    assert depois == ["limite_de_tentativas"] * 3
    assert total_envios(db) == 3


def test_no_dia_seguinte_as_tentativas_recomecam(client, db, monkeypatch, capsys):
    montar(client, db, inicio=-3)
    quebrar_o_envio(monkeypatch)
    for n in range(3):
        executar(db, agora=em(15 * n))
    monkeypatch.undo()
    amanha = datetime.combine(HOJE + timedelta(days=1), time(8, 0))
    resultado = executar(db, agora=amanha)[0]
    assert resultado.status == "enviado" and resultado.tentativas == 1
    assert capsys.readouterr().out.count("[E-MAIL") == 1


def test_erro_de_cada_tentativa_e_gravado(client, db, monkeypatch):
    montar(client, db)
    quebrar_o_envio(monkeypatch, "primeiro erro")
    executar(db, agora=em(0))
    quebrar_o_envio(monkeypatch, "segundo erro")
    executar(db, agora=em(15))
    db.expire_all()
    assert [r.erro for r in db.query(EnvioEmail).order_by(EnvioEmail.id)] == [
        "ConnectionError: primeiro erro", "ConnectionError: segundo erro"]


def test_erro_muito_longo_e_cortado(client, db, monkeypatch):
    montar(client, db)
    quebrar_o_envio(monkeypatch, "x" * 5000)
    executar(db)
    db.expire_all()
    assert len(db.query(EnvioEmail).one().erro) == 1000


def test_falha_de_uma_horta_nao_atrapalha_a_outra(client, db, monkeypatch):
    admin, horta, rep, especie = montar(client, db)
    outra = criar_horta_no_banco(db, admin, nome="Outra", notificacao_email=True)
    registrar(client, admin, especie, outra, data_plantio=dia(-1))
    chamadas = []

    def so_a_primeira_quebra(destinatarios, assunto, corpo):
        chamadas.append(assunto)
        if "Horta Comunitária" in assunto:
            raise ConnectionError("fora do ar")

    monkeypatch.setattr(envio, "enviar_email", so_a_primeira_quebra)
    status = {r.horta_nome: r.status for r in executar(db)}
    assert status == {"Horta Comunitária": "falhou", "Outra": "enviado"}


def test_falha_final_vai_para_o_log(client, db, monkeypatch, caplog):
    montar(client, db)
    quebrar_o_envio(monkeypatch, "fora do ar")
    with caplog.at_level("ERROR"):
        for n in range(3):
            executar(db, agora=em(15 * n))
    assert "não enviado após 3 tentativas" in caplog.text and "fora do ar" in caplog.text


def test_intervalo_e_limite_vem_da_configuracao(client, db, monkeypatch):
    from backend.app.core.config import get_settings
    montar(client, db)
    monkeypatch.setattr(get_settings(), "email_reenvio_intervalo_min", 5)
    monkeypatch.setattr(get_settings(), "email_reenvio_max_tentativas", 2)
    quebrar_o_envio(monkeypatch)
    assert executar(db, agora=em(0))[0].proxima_tentativa == em(5)
    assert executar(db, agora=em(5))[0].status == "falha_definitiva"
    assert executar(db, agora=em(10))[0].status == "limite_de_tentativas"


def test_modo_smtp_ainda_nao_implementado_nao_conta_como_falha(client, db, monkeypatch):
    montar(client, db)
    monkeypatch.setattr(envio, "_enviar_por_smtp", envio._enviar_por_smtp)
    from backend.app.core.config import get_settings
    monkeypatch.setattr(get_settings(), "email_modo", "smtp")
    with pytest.raises(NotImplementedError):
        executar(db)
    assert total_envios(db) == 0


# ---------- e-mail em modo console ----------

def test_modo_console_escreve_no_terminal(capsys):
    envio.enviar_email(["a@teste.com", "b@teste.com"], "Assunto X", "Corpo do e-mail")
    saida = capsys.readouterr().out
    assert "a@teste.com, b@teste.com" in saida and "Assunto:  Assunto X" in saida
    assert "Corpo do e-mail" in saida and "nada foi enviado" in saida


def test_enviar_sem_destinatario_e_erro():
    with pytest.raises(ValueError):
        envio.enviar_email([], "x", "y")


# ---------- texto do resumo ----------

def alerta(tipo="irrigacao", texto="Hoje", turno="manha", dias=0, nome="Alface"):
    return Alerta(tipo=tipo, urgencia="hoje" if dias == 0 else "atrasado", texto=texto,
                  dias=dias, data_prevista=date(2026, 12, 6) + timedelta(days=dias), turno=turno,
                  horta_id=1, horta_nome="H", plantio_id=1, especie_id=1, especie_nome=nome,
                  irrigacao_id=1 if tipo == "irrigacao" else None)


def test_texto_do_resumo():
    assunto, corpo = montar_resumo_diario(
        "Horta Central", date(2026, 12, 6),
        [alerta(), alerta(turno="tarde"), alerta(tipo="colheita", turno=None, nome="Rúcula")],
        [alerta(texto="Atrasado há 2 dias", dias=-2)],
    )
    assert assunto == "Resumo diário - Horta Central - 06/12/2026"
    assert "Tarefas de hoje (3):" in corpo
    assert "- Irrigar Alface (manhã)" in corpo and "- Irrigar Alface (tarde)" in corpo
    assert "- Colher Rúcula (colheita prevista para hoje)" in corpo
    assert "Atrasados (1):" in corpo
    assert "- Irrigar Alface (manhã) - Atrasado há 2 dias (previsto para 04/12/2026)" in corpo


def test_texto_omite_secoes_vazias():
    _, corpo = montar_resumo_diario("H", date(2026, 12, 6), [alerta()], [])
    assert "Atrasados" not in corpo and "Tarefas de hoje" in corpo


def test_texto_limita_secoes_longas():
    muitos = [alerta(texto="Atrasado há 1 dia", dias=-1) for _ in range(35)]
    _, corpo = montar_resumo_diario("H", date(2026, 12, 6), [], muitos)
    assert "Atrasados (35):" in corpo and "... e mais 15" in corpo
    assert corpo.count("- Irrigar") == 20
