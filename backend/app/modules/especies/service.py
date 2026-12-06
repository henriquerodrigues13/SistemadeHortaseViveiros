from backend.app.core.exceptions import Conflito, NaoEncontrado, RegraViolada
from backend.app.core.texto import normalizar
from backend.app.modules.especies.models import Especie
from backend.app.modules.especies.schemas import EspecieAtualizacao, EspecieEntrada
from backend.app.modules.plantios.models import Plantio
from sqlalchemy import func, select
from sqlalchemy.orm import Session

# Campos que aceitam null na atualização (limpar o valor). Os demais ignoram null.
CAMPOS_LIMPAVEIS = {"nome_cientifico", "dicas_cultivo"}


def _garantir_nome_livre(db: Session, nome: str, ignorar_id: int | None = None) -> None:
    consulta = select(Especie.id).where(func.lower(Especie.nome_popular) == nome.lower())
    if ignorar_id is not None:
        consulta = consulta.where(Especie.id != ignorar_id)
    if db.scalars(consulta).first() is not None:
        raise Conflito("Já existe uma espécie com este nome popular.", campo="nome_popular")


def criar_especie(db: Session, dados: EspecieEntrada) -> Especie:
    _garantir_nome_livre(db, dados.nome_popular)
    especie = Especie(**dados.model_dump(), ativo=True)
    db.add(especie)
    db.commit()
    db.refresh(especie)
    return especie


def listar_especies(
    db: Session, incluir_inativas: bool = False, busca: str | None = None
) -> list[Especie]:
    consulta = select(Especie).order_by(func.lower(Especie.nome_popular))
    termo = normalizar(busca)
    if termo:
        # escapa % e _ para o termo ser buscado como texto comum
        termo = termo.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        consulta = consulta.where(Especie.nome_busca.like(f"%{termo}%", escape="\\"))
    if not incluir_inativas:
        consulta = consulta.where(Especie.ativo.is_(True))
    return list(db.scalars(consulta).all())


def obter_especie(db: Session, especie_id: int) -> Especie:
    especie = db.get(Especie, especie_id)
    if especie is None:
        raise NaoEncontrado("Espécie não encontrada.")
    return especie


def atualizar_especie(db: Session, especie_id: int, dados: EspecieAtualizacao) -> Especie:
    especie = obter_especie(db, especie_id)
    campos = {
        campo: valor
        for campo, valor in dados.model_dump(exclude_unset=True).items()
        if valor is not None or campo in CAMPOS_LIMPAVEIS
    }
    if "nome_popular" in campos:
        _garantir_nome_livre(db, campos["nome_popular"], ignorar_id=especie.id)
    for campo, valor in campos.items():
        setattr(especie, campo, valor)
    db.commit()
    db.refresh(especie)
    return especie


def inativar_especie(db: Session, especie_id: int) -> Especie:
    especie = obter_especie(db, especie_id)
    especie.ativo = False
    db.commit()
    db.refresh(especie)
    return especie


def excluir_especie(db: Session, especie_id: int) -> None:
    especie = obter_especie(db, especie_id)
    total = db.scalar(
        select(func.count()).select_from(Plantio).where(Plantio.especie_id == especie.id)
    )
    if total > 0:
        raise RegraViolada(
            "Esta espécie tem plantios vinculados e não pode ser excluída. "
            "Inative-a em vez de excluir."
        )
    db.delete(especie)
    db.commit()
