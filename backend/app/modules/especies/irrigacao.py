"""Frequência de irrigação de cada nível de necessidade de água.

Fonte única da regra: o cronograma de irrigação (RF10) deve ler esta tabela.
"""
from dataclasses import dataclass


@dataclass(frozen=True)
class FrequenciaIrrigacao:
    intervalo_dias: int      # de quantos em quantos dias há rega
    regas_por_dia: int       # quantas regas em cada dia de rega
    turnos: tuple[str, ...]  # turnos padrão de cada rega no dia
    descricao: str


FREQUENCIAS: dict[str, FrequenciaIrrigacao] = {
    "baixa": FrequenciaIrrigacao(2, 1, ("manha",), "1 vez a cada 2 dias"),
    "media": FrequenciaIrrigacao(1, 1, ("manha",), "1 vez por dia"),
    "alta": FrequenciaIrrigacao(1, 2, ("manha", "tarde"), "2 vezes por dia (manhã e tarde)"),
}


def frequencia_de(necessidade_agua: str) -> FrequenciaIrrigacao:
    return FREQUENCIAS[necessidade_agua]


def descricao_frequencia(necessidade_agua: str) -> str:
    return FREQUENCIAS[necessidade_agua].descricao
