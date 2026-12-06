from typing import TYPE_CHECKING

from backend.app.core.database import Base
from backend.app.core.texto import normalizar
from sqlalchemy import Boolean, Integer, String, Text, event
from sqlalchemy.orm import Mapped, mapped_column, relationship

if TYPE_CHECKING:
    from backend.app.modules.plantios.models import Plantio
    from backend.app.modules.viveiro.models import LoteMudas


class Especie(Base):
    __tablename__ = "especie"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    nome_popular: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    nome_cientifico: Mapped[str | None] = mapped_column(String(150))
    tipo: Mapped[str] = mapped_column(String(30), nullable=False)
    ciclo_dias: Mapped[int] = mapped_column(Integer, nullable=False)
    necessidade_agua: Mapped[str] = mapped_column(
        String(30), nullable=False, server_default="media"
    )
    necessidade_luz: Mapped[str] = mapped_column(String(30), nullable=False)
    dicas_cultivo: Mapped[str | None] = mapped_column(Text)
    ativo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    # Nomes popular e científico sem acento e em minúsculas, para a busca (RF08).
    # Mantido sozinho pelos eventos no fim deste arquivo.
    nome_busca: Mapped[str] = mapped_column(
        String(260), nullable=False, server_default="", default=""
    )

    plantios: Mapped[list["Plantio"]] = relationship(back_populates="especie")
    lotes_mudas: Mapped[list["LoteMudas"]] = relationship(back_populates="especie")


@event.listens_for(Especie, "before_insert")
@event.listens_for(Especie, "before_update")
def atualizar_nome_busca(mapper, connection, especie: Especie) -> None:
    # Uma quebra de linha separa os dois nomes: o termo de busca nunca contém
    # quebra de linha, então não casa um pedaço de um nome com um pedaço do outro.
    especie.nome_busca = (
        normalizar(especie.nome_popular) + "\n" + normalizar(especie.nome_cientifico)
    )
