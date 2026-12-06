from typing import TYPE_CHECKING

from backend.app.core.database import Base
from sqlalchemy import Boolean, Integer, String, Text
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
    intervalo_irrigacao_dias: Mapped[int] = mapped_column(Integer, nullable=False)
    necessidade_agua: Mapped[str] = mapped_column(
        String(30), nullable=False, server_default="media"
    )
    necessidade_luz: Mapped[str] = mapped_column(String(30), nullable=False)
    dicas_cultivo: Mapped[str | None] = mapped_column(Text)
    ativo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    plantios: Mapped[list["Plantio"]] = relationship(back_populates="especie")
    lotes_mudas: Mapped[list["LoteMudas"]] = relationship(back_populates="especie")