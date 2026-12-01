from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

class HortaEntrada(BaseModel):
    nome: str = Field(min_length=2, max_length=100)
    localizacao: str = Field(min_length=2, max_length=200)
    area: float = Field(gt=0)
    capacidade_plantas: int = Field(gt=0)
    tipo: Literal["horta", "viveiro"]
    notificacao_email: bool = True

class HortaResposta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str
    localizacao: str
    area: float
    capacidade_plantas: int
    tipo: str
    ativo: bool
    notificacao_email: bool
    ocupacao: int = 0
    capacidade_livre: int = 0

class HortaAtualizacao(BaseModel):
    nome: str | None = Field(default=None, min_length=2, max_length=100)
    localizacao: str | None = Field(default=None, min_length=2, max_length=200)
    area: float | None = Field(default=None, gt=0)
    capacidade_plantas: int | None = Field(default=None, gt=0)
    tipo: Literal["horta", "viveiro"] | None = None
    notificacao_email: bool | None = None
