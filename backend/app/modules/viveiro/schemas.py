from datetime import date

from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints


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


class DoacaoEntrada(BaseModel):
    quantidade: int = Field(gt=0)
    # Os espaços das pontas saem antes de medir o tamanho: "   " é recusado.
    destinatario: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)
    ]
    # Se não vier, vale hoje.
    data: date | None = None


class MovimentacaoResposta(BaseModel):
    id: int
    lote_mudas_id: int
    tipo: str  # "plantio" ou "doacao"
    quantidade: int
    data: date
    destinatario: str | None = None
    plantio_id: int | None = None
    usuario_id: int | None = None
    usuario_nome: str | None = None
    saldo_apos: int  # saldo do lote logo depois desta movimentação
