from datetime import date

from pydantic import BaseModel, ConfigDict, Field


class PlantioEntrada(BaseModel):
    especie_id: int = Field(gt=0)
    horta_id: int = Field(gt=0)
    data_plantio: date
    quantidade: int = Field(gt=0)
    # Se vier, o plantio usa mudas desse lote e a quantidade sai do estoque dele.
    lote_mudas_id: int | None = Field(default=None, gt=0)


class PlantioAtualizacao(BaseModel):
    quantidade: int | None = Field(default=None, gt=0)
    data_plantio: date | None = None


class IrrigacaoRegistro(BaseModel):
    # Se não vier, vale hoje.
    data_realizada: date | None = None


class IrrigacaoResposta(BaseModel):
    id: int
    data_prevista: date
    turno: str
    data_realizada: date | None = None
    usuario_id: int | None = None
    usuario_nome: str | None = None
    status: str


class PlantioResposta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    especie_id: int
    horta_id: int
    data_plantio: date
    quantidade: int
    data_prevista_colheita: date
    situacao: str
    irrigacoes: list[IrrigacaoResposta] = []


class HistoricoIrrigacao(BaseModel):
    irrigacao_id: int
    plantio_id: int
    especie_id: int
    especie_nome: str
    data_prevista: date
    turno: str
    data_realizada: date
    usuario_id: int | None = None
    usuario_nome: str | None = None


class EventoCronograma(BaseModel):
    """Um acontecimento do cronograma: plantio, irrigação ou colheita prevista."""
    tipo: str  # "plantio", "irrigacao" ou "colheita_prevista"
    data: date
    plantio_id: int
    especie_id: int
    especie_nome: str
    quantidade: int
    # só nas irrigações
    irrigacao_id: int | None = None
    turno: str | None = None
    status: str | None = None  # realizada, pendente ou atrasada
    data_realizada: date | None = None
    usuario_nome: str | None = None


class ResumoCronograma(BaseModel):
    plantios: int = 0
    irrigacoes: int = 0
    irrigacoes_atrasadas: int = 0
    colheitas_previstas: int = 0


class CronogramaResposta(BaseModel):
    horta_id: int
    data_inicio: date
    data_fim: date
    resumo: ResumoCronograma
    eventos: list[EventoCronograma]
