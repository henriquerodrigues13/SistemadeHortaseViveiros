from datetime import datetime

from pydantic import BaseModel


class RegistroAuditoria(BaseModel):
    id: int
    entidade: str  # "plantio" ou "irrigacao"
    id_registro: int
    operacao: str  # "criar", "alterar" ou "remover"
    data_hora: datetime  # em UTC
    usuario_id: int
    usuario_nome: str
    horta_id: int | None = None
    detalhes: str | None = None
