from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.core.database import Base

if TYPE_CHECKING:
    from backend.app.modules.usuarios.models import Usuario


class LogAuditoria(Base):
    __tablename__ = "log_auditoria"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    entidade_afetada: Mapped[str] = mapped_column(String(20), nullable=False)
    id_registro: Mapped[int] = mapped_column(Integer, nullable=False)
    operacao: Mapped[str] = mapped_column(String(20), nullable=False)
    data_hora: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), nullable=False
    )

    usuario_id: Mapped[int] = mapped_column(
        ForeignKey("usuario.id", ondelete="RESTRICT"), nullable=False
    )

    usuario: Mapped["Usuario"] = relationship()