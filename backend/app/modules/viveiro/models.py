from datetime import date
from typing import TYPE_CHECKING

from backend.app.core.database import Base
from sqlalchemy import CheckConstraint, Date, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

if TYPE_CHECKING:
    from backend.app.modules.especies.models import Especie
    from backend.app.modules.hortas.models import Horta
    from backend.app.modules.plantios.models import Plantio
    from backend.app.modules.usuarios.models import Usuario


MOVIMENTACAO_PLANTIO = "plantio"
MOVIMENTACAO_DOACAO = "doacao"


class LoteMudas(Base):
    __tablename__ = "lote_mudas"
    __table_args__ = (
        CheckConstraint("saldo >= 0", name="ck_lote_mudas_saldo_nao_negativo"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    quantidade_produzida: Mapped[int] = mapped_column(Integer, nullable=False)
    saldo: Mapped[int] = mapped_column(Integer, nullable=False)
    data_producao: Mapped[date] = mapped_column(Date, nullable=False)

    especie_id: Mapped[int] = mapped_column(
        ForeignKey("especie.id", ondelete="RESTRICT"), nullable=False
    )
    horta_id: Mapped[int] = mapped_column(
        ForeignKey("horta.id", ondelete="RESTRICT"), nullable=False
    )

    especie: Mapped["Especie"] = relationship(back_populates="lotes_mudas")
    horta: Mapped["Horta"] = relationship(back_populates="lotes_mudas")
    movimentacoes: Mapped[list["MovimentacaoMudas"]] = relationship(
        back_populates="lote_mudas"
    )


class MovimentacaoMudas(Base):
    __tablename__ = "movimentacao_mudas"
    __table_args__ = (
        CheckConstraint("quantidade > 0", name="ck_movimentacao_mudas_quantidade_positiva"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    tipo_movimentacao: Mapped[str] = mapped_column(String(20), nullable=False)
    quantidade: Mapped[int] = mapped_column(Integer, nullable=False)
    data: Mapped[date] = mapped_column(Date, nullable=False)
    # Quem recebeu as mudas (só nas doações)
    destinatario: Mapped[str | None] = mapped_column(String(100))

    lote_mudas_id: Mapped[int] = mapped_column(
        ForeignKey("lote_mudas.id", ondelete="RESTRICT"), nullable=False
    )
    plantio_id: Mapped[int | None] = mapped_column(
        ForeignKey("plantio.id", ondelete="SET NULL")
    )
    usuario_id: Mapped[int | None] = mapped_column(
        ForeignKey("usuario.id", ondelete="SET NULL", name="fk_movimentacao_mudas_usuario")
    )

    lote_mudas: Mapped["LoteMudas"] = relationship(back_populates="movimentacoes")
    plantio: Mapped["Plantio | None"] = relationship(back_populates="movimentacoes_mudas")
    usuario: Mapped["Usuario | None"] = relationship()