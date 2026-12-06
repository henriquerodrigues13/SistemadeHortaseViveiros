from datetime import date

from pydantic import BaseModel


class Alerta(BaseModel):
    tipo: str  # "irrigacao" ou "colheita"
    urgencia: str  # "atrasado", "hoje" ou "amanha" (o front escolhe a cor por aqui)
    texto: str  # "Atrasado há 2 dias", "Hoje" ou "Amanhã" (mostrado junto com a cor)
    dias: int  # negativo = dias de atraso; 0 = hoje; 1 = amanhã
    data_prevista: date
    turno: str | None = None
    horta_id: int
    horta_nome: str
    plantio_id: int
    especie_id: int
    especie_nome: str
    irrigacao_id: int | None = None


class ResumoAlertas(BaseModel):
    total: int = 0
    atrasados: int = 0
    hoje: int = 0
    amanha: int = 0


class AlertasResposta(BaseModel):
    resumo: ResumoAlertas
    alertas: list[Alerta]
