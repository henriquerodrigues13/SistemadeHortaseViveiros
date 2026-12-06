from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field

Unidade = Literal["kg", "g", "unidade", "maco", "caixa"]
Destino = Literal["consumo", "venda", "doacao", "troca", "outro"]


class ColheitaEntrada(BaseModel):
    plantio_id: int = Field(gt=0)
    quantidade: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    unidade: Unidade
    data: date
    destino: Destino
    # False: ainda há o que colher (o plantio fica "colhido parcialmente").
    # True: é a última colheita (o plantio fica "colhido" e libera a capacidade da horta).
    encerra_plantio: bool = False


class ColheitaResposta(BaseModel):
    id: int
    plantio_id: int
    quantidade: float
    unidade: str
    data: date
    destino: str
    usuario_id: int | None = None  # só aparece para quem pode ver (privacidade)
    usuario_nome: str | None = None
    situacao_plantio: str


class ResumoProducao(BaseModel):
    especie_id: int
    especie_nome: str
    unidade: str
    total_colhido: float
    quantidade_colheitas: int
