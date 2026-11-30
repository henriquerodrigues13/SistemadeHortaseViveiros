from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator




class CadastroAdministrador(BaseModel):
    nome: str = Field(min_length=2, max_length=100)
    email: EmailStr
    senha: str = Field(min_length=8, max_length=72)
    telefone: str | None = None

    @field_validator("email")
    @classmethod
    def normalizar_email(cls, valor: str) -> str:
        return valor.strip().lower()

class LoginEntrada(BaseModel):
    email: EmailStr
    senha: str

    @field_validator("email")
    @classmethod
    def normalizar_email(cls, valor: str) -> str:
        return valor.strip().lower()

class TokenResposta(BaseModel):
    access_token: str
    token_type: str

class UsuarioResposta(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    nome: str
    email: EmailStr
    telefone: str | None = None
    tipo_perfil: str

