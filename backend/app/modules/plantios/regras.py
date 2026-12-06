"""Regras de cálculo de plantio e irrigação (RF09, RF10, RF14, RF15).

Funções puras: não usam banco, relógio nem rede. Quem chama (o service) passa
os dados e a data de hoje, e grava o resultado. Por isso dá para testar tudo
sem banco.
"""
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Literal

from backend.app.modules.especies.irrigacao import FREQUENCIAS

Turno = Literal["manha", "tarde"]
StatusIrrigacao = Literal["realizada", "pendente", "atrasada"]

TURNO_PADRAO: Turno = "manha"


@dataclass(frozen=True)
class IrrigacaoPrevista:
    """Uma rega prevista no cronograma: um dia e um turno."""
    data: date
    turno: Turno


@dataclass(frozen=True)
class IrrigacaoExistente:
    """Uma irrigação que já está gravada (vinda do banco)."""
    id: int
    data_prevista: date
    data_realizada: date | None = None
    turno: Turno = TURNO_PADRAO


@dataclass(frozen=True)
class PlanoRecalculo:
    """O que fazer com as irrigações depois de mudar as datas do plantio."""
    manter: list[IrrigacaoExistente]   # já realizadas, ou pendentes que continuam valendo
    remover: list[IrrigacaoExistente]  # pendentes/atrasadas que não valem mais
    criar: list[IrrigacaoPrevista]     # novas irrigações a gravar


# ---------- RF09 ----------

def calcular_data_colheita(data_plantio: date, ciclo_dias: int) -> date:
    """Data prevista de colheita = data do plantio + ciclo da espécie."""
    if ciclo_dias <= 0:
        raise ValueError("O ciclo da espécie deve ser maior que zero.")
    return data_plantio + timedelta(days=ciclo_dias)


# ---------- RF10 ----------

def gerar_cronograma_irrigacao(
    data_plantio: date, data_colheita: date, necessidade_agua: str
) -> list[IrrigacaoPrevista]:
    """Datas de irrigação do dia do plantio até a colheita prevista (inclusive).

    A frequência vem da necessidade de água da espécie (ver `FREQUENCIAS`):
    baixa = a cada 2 dias, média = todo dia, alta = todo dia, de manhã e à tarde.
    A primeira rega é no dia do plantio.
    """
    if data_colheita < data_plantio:
        raise ValueError("A colheita prevista não pode ser antes do plantio.")
    frequencia = FREQUENCIAS.get(necessidade_agua)
    if frequencia is None:
        raise ValueError(f"Necessidade de água desconhecida: {necessidade_agua!r}.")

    cronograma = []
    dia = data_plantio
    while dia <= data_colheita:
        cronograma.extend(IrrigacaoPrevista(dia, turno) for turno in frequencia.turnos)
        dia += timedelta(days=frequencia.intervalo_dias)
    return cronograma


# ---------- RF14 ----------

def status_irrigacao(
    data_prevista: date, data_realizada: date | None, hoje: date
) -> StatusIrrigacao:
    """Realizada (tem data de realização), atrasada (a data prevista já passou
    e não foi feita) ou pendente (ainda dentro do prazo, inclusive hoje)."""
    if data_realizada is not None:
        return "realizada"
    if data_prevista < hoje:
        return "atrasada"
    return "pendente"


# ---------- RF15 ----------

def recalcular_irrigacoes(
    existentes: list[IrrigacaoExistente],
    data_plantio: date,
    data_colheita: date,
    necessidade_agua: str,
) -> PlanoRecalculo:
    """Recalcula o cronograma depois de mudar as datas (ou a espécie).

    - Irrigações já realizadas são sempre mantidas, mesmo fora do novo período.
    - Irrigações não realizadas que continuam no novo cronograma são mantidas.
    - As demais não realizadas saem (`remover`).
    - Datas novas ainda sem irrigação entram em `criar`. Um dia/turno que já foi
      realizado não é criado de novo.
    """
    novo = gerar_cronograma_irrigacao(data_plantio, data_colheita, necessidade_agua)
    previstas = set(novo)

    manter: list[IrrigacaoExistente] = []
    remover: list[IrrigacaoExistente] = []
    cobertas: set[IrrigacaoPrevista] = set()

    for item in sorted(existentes, key=lambda i: (i.data_prevista, i.turno, i.id)):
        ponto = IrrigacaoPrevista(item.data_prevista, item.turno)
        if item.data_realizada is not None:
            manter.append(item)
            cobertas.add(ponto)
        elif ponto in previstas and ponto not in cobertas:
            manter.append(item)
            cobertas.add(ponto)
        else:
            remover.append(item)

    criar = [p for p in novo if p not in cobertas]
    return PlanoRecalculo(manter=manter, remover=remover, criar=criar)


# ---------- RF16, RF17: alertas do painel ----------

JANELA_DO_ALERTA_DIAS = 1  # alerta a partir de 1 dia antes da data prevista

Urgencia = Literal["atrasado", "hoje", "amanha"]


@dataclass(frozen=True)
class ClassificacaoAlerta:
    urgencia: Urgencia
    texto: str
    dias: int  # negativo = atrasado; 0 = hoje; 1 = amanhã


def classificar_alerta(data_prevista: date, hoje: date) -> ClassificacaoAlerta | None:
    """Urgência e texto de uma irrigação ou colheita ainda não feita.

    Devolve None quando ainda está longe (mais de 1 dia). Atrasado é o que já
    passou da data; "hoje" e "amanhã" são os que estão a até 1 dia.
    """
    dias = (data_prevista - hoje).days
    if dias < 0:
        atraso = -dias
        return ClassificacaoAlerta(
            "atrasado", f"Atrasado há {atraso} dia{'s' if atraso > 1 else ''}", dias
        )
    if dias == 0:
        return ClassificacaoAlerta("hoje", "Hoje", 0)
    if dias <= JANELA_DO_ALERTA_DIAS:
        return ClassificacaoAlerta("amanha", "Amanhã", dias)
    return None
