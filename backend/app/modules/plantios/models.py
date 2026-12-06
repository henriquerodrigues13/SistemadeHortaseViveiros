from datetime import date
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, Date, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.core.database import Base

if TYPE_CHECKING:
    from backend.app.modules.colheitas.models import Colheita
    from backend.app.modules.especies.models import Especie
    from backend.app.modules.hortas.models import Horta
    from backend.app.modules.usuarios.models import Usuario
    from backend.app.modules.viveiro.models import MovimentacaoMudas


SITUACAO_EM_ANDAMENTO = "em andamento"
SITUACAO_COLHIDO_PARCIALMENTE = "colhido parcialmente"
SITUACAO_COLHIDO = "colhido"


class Plantio(Base):
    __tablename__ = "plantio"
    __table_args__ = (
        CheckConstraint("quantidade > 0", name="ck_plantio_quantidade_positiva"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    data_plantio: Mapped[date] = mapped_column(Date, nullable=False)
    quantidade: Mapped[int] = mapped_column(Integer, nullable=False)
    data_prevista_colheita: Mapped[date] = mapped_column(Date, nullable=False)
    situacao: Mapped[str] = mapped_column(String(30), nullable=False)

    especie_id: Mapped[int] = mapped_column(
        ForeignKey("especie.id", ondelete="RESTRICT"), nullable=False
    )
    horta_id: Mapped[int] = mapped_column(
        ForeignKey("horta.id", ondelete="RESTRICT"), nullable=False
    )

    especie: Mapped["Especie"] = relationship(back_populates="plantios")
    horta: Mapped["Horta"] = relationship(back_populates="plantios")
    irrigacoes: Mapped[list["Irrigacao"]] = relationship(
        back_populates="plantio", passive_deletes=True
    )
    colheitas: Mapped[list["Colheita"]] = relationship(back_populates="plantio")
    movimentacoes_mudas: Mapped[list["MovimentacaoMudas"]] = relationship(
        back_populates="plantio"
    )


class Irrigacao(Base):
    __tablename__ = "irrigacao"
    __table_args__ = (
        UniqueConstraint(
            "plantio_id", "data_prevista", "turno", name="uq_irrigacao_plantio_data_turno"
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    data_prevista: Mapped[date] = mapped_column(Date, nullable=False)
    data_realizada: Mapped[date | None] = mapped_column(Date)
    turno: Mapped[str] = mapped_column(String(10), nullable=False, server_default="manha")

    plantio_id: Mapped[int] = mapped_column(
        ForeignKey("plantio.id", ondelete="CASCADE"), nullable=False
    )
    usuario_id: Mapped[int | None] = mapped_column(
        ForeignKey("usuario.id", ondelete="SET NULL")
    )

    plantio: Mapped["Plantio"] = relationship(back_populates="irrigacoes")
    usuario: Mapped["Usuario | None"] = relationship()