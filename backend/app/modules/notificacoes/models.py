from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.core.database import Base

if TYPE_CHECKING:
    from backend.app.modules.hortas.models import Horta


class EnvioEmail(Base):
    __tablename__ = "envio_email"
    __table_args__ = (
        CheckConstraint("numero_tentativas >= 1", name="ck_envio_email_tentativa_positiva"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    data_hora: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), nullable=False
    )
    numero_tentativas: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False)

    horta_id: Mapped[int] = mapped_column(
        ForeignKey("horta.id", ondelete="CASCADE"), nullable=False
    )

    horta: Mapped["Horta"] = relationship(back_populates="envios_email")