from typing import Annotated, Literal

from backend.app.modules.especies.irrigacao import descricao_frequencia
from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    computed_field,
    field_validator,
)

TipoEspecie = Literal["hortalica", "fruta", "tempero", "medicinal", "arvore", "outro"]
NivelAgua = Literal["baixa", "media", "alta"]
NivelLuz = Literal["sol_pleno", "meia_sombra", "sombra"]


# Corta os espaços das pontas ANTES de medir o tamanho: um nome só com espaços é recusado.
NomePopular = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)
]


def _limpar(valor: str | None) -> str | None:
    if valor is None:
        return None
    valor = valor.strip()
    return valor or None


class EspecieEntrada(BaseModel):
    nome_popular: NomePopular
    nome_cientifico: str | None = Field(default=None, max_length=150)
    tipo: TipoEspecie
    ciclo_dias: int = Field(gt=0)
    necessidade_agua: NivelAgua
    necessidade_luz: NivelLuz
    dicas_cultivo: str | None = Field(default=None, max_length=2000)

    @field_validator("nome_cientifico", "dicas_cultivo")
    @classmethod
    def limpar_opcionais(cls, valor: str | None) -> str | None:
        return _limpar(valor)


class EspecieAtualizacao(BaseModel):
    nome_popular: NomePopular | None = None
    nome_cientifico: str | None = Field(default=None, max_length=150)
    tipo: TipoEspecie | None = None
    ciclo_dias: int | None = Field(default=None, gt=0)
    necessidade_agua: NivelAgua | None = None
    necessidade_luz: NivelLuz | None = None
    dicas_cultivo: str | None = Field(default=None, max_length=2000)
    ativo: bool | None = None

    @field_validator("nome_cientifico", "dicas_cultivo")
    @classmethod
    def limpar_opcionais(cls, valor: str | None) -> str | None:
        return _limpar(valor)


class EspecieResposta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome_popular: str
    nome_cientifico: str | None = None
    tipo: str
    ciclo_dias: int
    necessidade_agua: str
    necessidade_luz: str
    dicas_cultivo: str | None = None
    ativo: bool

    @computed_field
    @property
    def frequencia_irrigacao(self) -> str:
        return descricao_frequencia(self.necessidade_agua)
