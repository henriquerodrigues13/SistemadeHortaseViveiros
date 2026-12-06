from datetime import date, timedelta

import pytest
from backend.app.modules.plantios.regras import (
    IrrigacaoExistente,
    IrrigacaoPrevista,
    calcular_data_colheita,
    gerar_cronograma_irrigacao,
    recalcular_irrigacoes,
    status_irrigacao,
)

D = date(2026, 3, 1)


def dias(cronograma):
    return [i.data for i in cronograma]


# ---------- RF09: data de colheita ----------

def test_colheita_e_plantio_mais_ciclo():
    assert calcular_data_colheita(date(2026, 3, 1), 45) == date(2026, 4, 15)


def test_colheita_atravessa_mes_e_ano():
    assert calcular_data_colheita(date(2026, 12, 20), 30) == date(2027, 1, 19)


def test_colheita_em_ano_bissexto():
    assert calcular_data_colheita(date(2028, 2, 20), 10) == date(2028, 3, 1)


@pytest.mark.parametrize("ciclo", [0, -5])
def test_ciclo_invalido(ciclo):
    with pytest.raises(ValueError):
        calcular_data_colheita(D, ciclo)


# ---------- RF10: cronograma ----------

def test_media_rega_todo_dia_do_plantio_ate_a_colheita_inclusive():
    cron = gerar_cronograma_irrigacao(D, D + timedelta(days=4), "media")
    assert dias(cron) == [D + timedelta(days=n) for n in range(5)]
    assert {i.turno for i in cron} == {"manha"}


def test_baixa_rega_a_cada_dois_dias():
    cron = gerar_cronograma_irrigacao(D, D + timedelta(days=6), "baixa")
    assert dias(cron) == [D + timedelta(days=n) for n in (0, 2, 4, 6)]


def test_baixa_nao_passa_da_colheita():
    cron = gerar_cronograma_irrigacao(D, D + timedelta(days=5), "baixa")
    assert dias(cron)[-1] == D + timedelta(days=4)


def test_alta_gera_manha_e_tarde_em_cada_dia():
    cron = gerar_cronograma_irrigacao(D, D + timedelta(days=2), "alta")
    assert len(cron) == 6
    assert cron[0] == IrrigacaoPrevista(D, "manha")
    assert cron[1] == IrrigacaoPrevista(D, "tarde")
    assert cron[2] == IrrigacaoPrevista(D + timedelta(days=1), "manha")


def test_colheita_no_mesmo_dia_do_plantio_gera_uma_rega():
    assert len(gerar_cronograma_irrigacao(D, D, "media")) == 1
    assert len(gerar_cronograma_irrigacao(D, D, "alta")) == 2


def test_cronograma_vem_em_ordem_de_data():
    cron = gerar_cronograma_irrigacao(D, D + timedelta(days=30), "alta")
    assert cron == sorted(cron, key=lambda i: (i.data, i.turno != "manha"))


def test_cronograma_colheita_antes_do_plantio():
    with pytest.raises(ValueError):
        gerar_cronograma_irrigacao(D, D - timedelta(days=1), "media")


def test_cronograma_necessidade_desconhecida():
    with pytest.raises(ValueError):
        gerar_cronograma_irrigacao(D, D + timedelta(days=3), "enorme")


def test_cronograma_integrado_com_a_data_de_colheita():
    colheita = calcular_data_colheita(D, 45)
    assert len(gerar_cronograma_irrigacao(D, colheita, "media")) == 46
    assert len(gerar_cronograma_irrigacao(D, colheita, "alta")) == 92
    assert len(gerar_cronograma_irrigacao(D, colheita, "baixa")) == 23


# ---------- RF14: status ----------

HOJE = date(2026, 3, 10)


def test_status_realizada_mesmo_com_data_prevista_no_passado():
    assert status_irrigacao(date(2026, 3, 1), date(2026, 3, 2), HOJE) == "realizada"


def test_status_realizada_com_data_prevista_no_futuro():
    assert status_irrigacao(date(2026, 3, 20), date(2026, 3, 9), HOJE) == "realizada"


def test_status_atrasada_quando_a_data_passou():
    assert status_irrigacao(date(2026, 3, 9), None, HOJE) == "atrasada"


def test_status_pendente_hoje_e_no_futuro():
    assert status_irrigacao(HOJE, None, HOJE) == "pendente"
    assert status_irrigacao(date(2026, 3, 11), None, HOJE) == "pendente"


# ---------- RF15: recálculo ----------

def existente(id_, n, realizada=False, turno="manha"):
    dia = D + timedelta(days=n)
    return IrrigacaoExistente(id_, dia, dia if realizada else None, turno)


def test_recalculo_sem_mudanca_nao_altera_nada():
    existentes = [existente(i, i) for i in range(5)]
    plano = recalcular_irrigacoes(existentes, D, D + timedelta(days=4), "media")
    assert len(plano.manter) == 5 and plano.remover == [] and plano.criar == []


def test_recalculo_mantem_as_realizadas_mesmo_fora_do_novo_periodo():
    existentes = [existente(1, 0, realizada=True), existente(2, 1, realizada=True),
                  existente(3, 2), existente(4, 3)]
    novo_plantio = D + timedelta(days=10)
    novo_fim = novo_plantio + timedelta(days=2)
    plano = recalcular_irrigacoes(existentes, novo_plantio, novo_fim, "media")
    assert [i.id for i in plano.manter] == [1, 2]
    assert [i.id for i in plano.remover] == [3, 4]
    assert dias(plano.criar) == [novo_plantio + timedelta(days=n) for n in range(3)]


def test_recalculo_com_colheita_adiada_so_cria_as_novas():
    existentes = [existente(i, i) for i in range(3)]
    plano = recalcular_irrigacoes(existentes, D, D + timedelta(days=5), "media")
    assert plano.remover == []
    assert dias(plano.criar) == [D + timedelta(days=n) for n in (3, 4, 5)]


def test_recalculo_com_colheita_antecipada_remove_so_as_pendentes_que_sobram():
    existentes = [existente(1, 0, realizada=True)] + [existente(i, i - 1) for i in range(2, 6)]
    plano = recalcular_irrigacoes(existentes, D, D + timedelta(days=2), "media")
    assert [i.id for i in plano.manter] == [1, 2, 3]
    assert [i.id for i in plano.remover] == [4, 5]
    assert plano.criar == []


def test_recalculo_nao_recria_dia_ja_realizado():
    existentes = [existente(1, 1, realizada=True)]
    plano = recalcular_irrigacoes(existentes, D, D + timedelta(days=2), "media")
    assert D + timedelta(days=1) not in dias(plano.criar)
    assert dias(plano.criar) == [D, D + timedelta(days=2)]


def test_recalculo_ao_mudar_a_necessidade_de_agua_para_alta():
    existentes = [existente(i, i) for i in range(3)]
    plano = recalcular_irrigacoes(existentes, D, D + timedelta(days=2), "alta")
    assert len(plano.manter) == 3 and plano.remover == []
    assert all(i.turno == "tarde" for i in plano.criar) and len(plano.criar) == 3


def test_recalculo_ao_mudar_a_necessidade_de_agua_para_baixa():
    existentes = [existente(i, i) for i in range(5)]
    plano = recalcular_irrigacoes(existentes, D, D + timedelta(days=4), "baixa")
    assert [i.id for i in plano.manter] == [0, 2, 4]
    assert [i.id for i in plano.remover] == [1, 3]


def test_recalculo_atrasadas_nao_realizadas_tambem_sao_recalculadas():
    existentes = [existente(1, 0), existente(2, 1)]  # ainda não realizadas
    novo = D + timedelta(days=30)
    plano = recalcular_irrigacoes(existentes, novo, novo + timedelta(days=1), "media")
    assert [i.id for i in plano.remover] == [1, 2] and plano.manter == []


def test_recalculo_duplicata_pendente_so_mantem_uma():
    existentes = [existente(1, 0), existente(2, 0)]
    plano = recalcular_irrigacoes(existentes, D, D, "media")
    assert [i.id for i in plano.manter] == [1] and [i.id for i in plano.remover] == [2]


def test_recalculo_sem_existentes_cria_tudo():
    plano = recalcular_irrigacoes([], D, D + timedelta(days=3), "media")
    assert plano.manter == [] and plano.remover == [] and len(plano.criar) == 4


def test_recalculo_datas_invalidas():
    with pytest.raises(ValueError):
        recalcular_irrigacoes([], D, D - timedelta(days=1), "media")


# ---------- RF16, RF17: classificação do alerta ----------

def test_alerta_atrasado_com_texto_no_plural_e_no_singular():
    from backend.app.modules.plantios.regras import classificar_alerta
    dois = classificar_alerta(HOJE - timedelta(days=2), HOJE)
    assert (dois.urgencia, dois.texto, dois.dias) == ("atrasado", "Atrasado há 2 dias", -2)
    um = classificar_alerta(HOJE - timedelta(days=1), HOJE)
    assert (um.urgencia, um.texto, um.dias) == ("atrasado", "Atrasado há 1 dia", -1)


def test_alerta_hoje_e_amanha():
    from backend.app.modules.plantios.regras import classificar_alerta
    hoje = classificar_alerta(HOJE, HOJE)
    assert (hoje.urgencia, hoje.texto, hoje.dias) == ("hoje", "Hoje", 0)
    amanha = classificar_alerta(HOJE + timedelta(days=1), HOJE)
    assert (amanha.urgencia, amanha.texto, amanha.dias) == ("amanha", "Amanhã", 1)


def test_sem_alerta_quando_falta_mais_de_um_dia():
    from backend.app.modules.plantios.regras import classificar_alerta
    assert classificar_alerta(HOJE + timedelta(days=2), HOJE) is None
    assert classificar_alerta(HOJE + timedelta(days=30), HOJE) is None


def test_atraso_grande():
    from backend.app.modules.plantios.regras import classificar_alerta
    assert classificar_alerta(HOJE - timedelta(days=45), HOJE).texto == "Atrasado há 45 dias"
