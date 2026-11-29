from datetime import date
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, Date, ForeignKey, Integer, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.core.database import Base

if TYPE_CHECKING:
    from backend.app.modules.plantios.models import Plantio
    from backend.app.modules.usuarios.models import Usuario


class Colheita(Base):
    __tablename__ = "colheita"
    __table_args__ = (
        CheckConstraint("quantidade > 0", name="ck_colheita_quantidade_positiva"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    data: Mapped[date] = mapped_column(Date, nullable=False)
    quantidade: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    unidade: Mapped[str] = mapped_column(String(20), nullable=False)
    destino: Mapped[str] = mapped_column(String(50), nullable=False)

    plantio_id: Mapped[int] = mapped_column(
        ForeignKey("plantio.id", ondelete="RESTRICT"), nullable=False
    )
    usuario_id: Mapped[int] = mapped_column(
        ForeignKey("usuario.id", ondelete="RESTRICT"), nullable=False
    )

    plantio: Mapped["Plantio"] = relationship(back_populates="colheitas")
    usuario: Mapped["Usuario"] = relationship()