from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

TipoEspecie = Literal["hortalica", "fruta", "tempero", "medicinal", "arvore", "outro"]
NivelAgua = Literal["baixa", "media", "alta"]
NivelLuz = Literal["sol_pleno", "meia_sombra", "sombra"]


def _limpar(valor: str | None) -> str | None:
    if valor is None:
        return None
    valor = valor.strip()
    return valor or None


class EspecieEntrada(BaseModel):
    nome_popular: str = Field(min_length=2, max_length=100)
    nome_cientifico: str | None = Field(default=None, max_length=150)
    tipo: TipoEspecie
    ciclo_dias: int = Field(gt=0)
    necessidade_agua: NivelAgua
    intervalo_irrigacao_dias: int = Field(gt=0)
    necessidade_luz: NivelLuz
    dicas_cultivo: str | None = Field(default=None, max_length=2000)

    @field_validator("nome_popular")
    @classmethod
    def normalizar_nome(cls, valor: str) -> str:
        return valor.strip()

    @field_validator("nome_cientifico", "dicas_cultivo")
    @classmethod
    def limpar_opcionais(cls, valor: str | None) -> str | None:
        return _limpar(valor)


class EspecieAtualizacao(BaseModel):
    nome_popular: str | None = Field(default=None, min_length=2, max_length=100)
    nome_cientifico: str | None = Field(default=None, max_length=150)
    tipo: TipoEspecie | None = None
    ciclo_dias: int | None = Field(default=None, gt=0)
    necessidade_agua: NivelAgua | None = None
    intervalo_irrigacao_dias: int | None = Field(default=None, gt=0)
    necessidade_luz: NivelLuz | None = None
    dicas_cultivo: str | None = Field(default=None, max_length=2000)
    ativo: bool | None = None

    @field_validator("nome_popular")
    @classmethod
    def normalizar_nome(cls, valor: str | None) -> str | None:
        return valor.strip() if valor is not None else None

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
    intervalo_irrigacao_dias: int
    necessidade_luz: str
    dicas_cultivo: str | None = None
    ativo: bool
