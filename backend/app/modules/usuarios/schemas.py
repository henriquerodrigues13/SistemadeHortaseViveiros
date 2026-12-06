from pydantic import BaseModel, Field, field_validator, EmailStr, ConfigDict

class ResponsavelEntrada(BaseModel):
    nome: str = Field(min_length=2, max_length=100)
    email: EmailStr
    senha: str = Field(min_length=8, max_length=72)
    telefone: str | None = None
    horta_id: int

    @field_validator("email")
    @classmethod
    def normalizar_email(cls, valor: str) -> str:
        return valor.strip().lower()

class ResponsavelResposta(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    nome: str
    email: EmailStr
    telefone: str | None = None
    tipo_perfil: str
    horta_id: int | None = None
    ativo: bool = True

class ResponsavelAtualizacao(BaseModel):
    nome: str | None = Field(default= None, min_length=2, max_length=100)
    telefone: str | None = None
    horta_id: int | None = None
    ativo: bool | None = None