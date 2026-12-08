"""Leitura das configurações do projeto a partir do arquivo .env."""

from datetime import datetime
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/app/core/config.py -> parents[2] é a pasta "backend"
BACKEND_DIR = Path(__file__).resolve().parents[2]


class settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Aplicação
    ambiente: Literal["desenvolvimento", "producao"] = "desenvolvimento"

    # Banco de dados
    database_url: str = f"sqlite:///{(BACKEND_DIR / 'data' / 'hortas.db').as_posix()}"

    # Segurança (sem valor padrão: se faltar no .env, a API não sobe)
    jwt_secret_key: SecretStr
    jwt_algorithm: str = "HS256"
    jwt_expira_minutos: int = 60

    # Administrador Hoot (sem valor padrão)
    admin_hoot_nome: str
    admin_hoot_email: str
    admin_hoot_senha: SecretStr

    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:3000"]

    # Valores dos requisitos
    tempo_resposta_max_segundos: int = 3
    alerta_antecedencia_dias: int = 1
    email_reenvio_intervalo_min: int = 15
    email_reenvio_max_tentativas: int = 3

    # E-mail
    email_modo: Literal["console", "smtp"] = "console"
    email_remetente: str = "hortas@exemplo.com"
    # Hora a partir da qual o resumo diário (RF21) pode ser enviado, no formato HH:MM
    email_resumo_hora: str = "07:00"
    smtp_host: str = ""
    smtp_porta: int = 587
    smtp_usuario: str = ""
    smtp_senha: SecretStr = SecretStr("")

    # Contas de demonstração (opcionais). Sem as senhas, o seed de demonstração não roda.
    demo_adm_nome: str = "Administradora de Demonstração"
    demo_adm_email: str | None = None
    demo_adm_senha: SecretStr | None = None
    demo_rep_nome: str = "Responsável de Demonstração"
    demo_rep_email: str | None = None
    demo_rep_senha: SecretStr | None = None

    @field_validator("email_resumo_hora")
    @classmethod
    def validar_hora_do_resumo(cls, valor: str) -> str:
        try:
            datetime.strptime(valor, "%H:%M")
        except ValueError as erro:
            raise ValueError("EMAIL_RESUMO_HORA deve estar no formato HH:MM, como 07:00") from erro
        return valor


@lru_cache
def get_settings() -> settings:
    """Cria as configurações uma única vez e reaproveita nas próximas chamadas."""
    return settings()
