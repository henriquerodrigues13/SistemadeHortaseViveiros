from datetime import date

from pydantic import BaseModel, Field


class LoteMudasEntrada(BaseModel):
    horta_id: int = Field(gt=0)
    especie_id: int = Field(gt=0)
    quantidade: int = Field(gt=0)
    data_producao: date


class LoteMudasResposta(BaseModel):
    id: int
    horta_id: int
    horta_nome: str
    especie_id: int
    especie_nome: str
    quantidade_produzida: int
    saldo: int
    data_producao: date
