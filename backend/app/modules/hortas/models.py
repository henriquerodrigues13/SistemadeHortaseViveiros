from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, ForeignKey, Integer, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.core.database import Base

if TYPE_CHECKING:
    from backend.app.modules.plantios.models import Plantio
    from backend.app.modules.usuarios.models import Usuario
    from backend.app.modules.viveiro.models import LoteMudas
    from backend.app.modules.notificacoes.models import EnvioEmail

TIPO_HORTA = "horta"
TIPO_VIVEIRO = "viveiro"


class Horta(Base):
    __tablename__ = "horta"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    nome: Mapped[str] = mapped_column(String(100), nullable=False)
    localizacao: Mapped[str] = mapped_column(String(200), nullable=False)
    area: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    capacidade_plantas: Mapped[int] = mapped_column(Integer, nullable=False)
    tipo: Mapped[str] = mapped_column(String(30), nullable=False)
    notificacao_email: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    ativo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    usuario_id: Mapped[int] = mapped_column(
        ForeignKey("usuario.id", ondelete="RESTRICT"), nullable=False
    )

    envios_email: Mapped[list["EnvioEmail"]] = relationship(
        back_populates="horta", passive_deletes=True
    )

    administrador: Mapped["Usuario"] = relationship(
        foreign_keys=[usuario_id], back_populates="hortas_administradas"
    )
    responsaveis: Mapped[list["Usuario"]] = relationship(
        foreign_keys="Usuario.horta_id", back_populates="horta"
    )
    plantios: Mapped[list["Plantio"]] = relationship(back_populates="horta")
    lotes_mudas: Mapped[list["LoteMudas"]] = relationship(back_populates="horta")