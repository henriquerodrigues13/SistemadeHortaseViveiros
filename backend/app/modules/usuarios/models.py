from typing import TYPE_CHECKING

from sqlalchemy import Boolean, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.core.database import Base

if TYPE_CHECKING:
    from backend.app.modules.hortas.models import Horta

PERFIL_ROOT = "root"
PERFIL_ADMIN = "adm"
PERFIL_RESPONSAVEL = "rep"

class Usuario(Base):
    __tablename__ = "usuario"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    nome: Mapped[str] = mapped_column(String(100), nullable=False)
    email: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    senha: Mapped[str] = mapped_column(String(255), nullable=False)
    telefone: Mapped[str | None] = mapped_column(String(20))
    tipo_perfil: Mapped[str] = mapped_column(String(20), nullable=False)
    ativo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    horta_id: Mapped[int | None] = mapped_column(
        ForeignKey("horta.id", ondelete="SET NULL", use_alter=True, name="fk_usuario_horta")
    )

    horta: Mapped["Horta | None"] = relationship(
        foreign_keys=[horta_id], back_populates="responsaveis"
    )
    hortas_administradas: Mapped[list["Horta"]] = relationship(
        foreign_keys="Horta.usuario_id", back_populates="administrador"
    )