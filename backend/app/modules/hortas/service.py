from backend.app.core.exceptions import NaoEncontrado, RegraViolada
from backend.app.core.permissoes import garantir_acesso_horta
from backend.app.modules.usuarios.models import (PERFIL_ADMIN, PERFIL_RESPONSAVEL, Usuario)
from backend.app.modules.plantios.models import SITUACAO_COLHIDO, Plantio
from backend.app.modules.hortas.schemas import HortaResposta, HortaEntrada, HortaAtualizacao
from backend.app.modules.hortas.models import Horta
from sqlalchemy import select, func
from sqlalchemy.orm import Session


def criar_horta(db: Session, usuario: Usuario, dados: HortaEntrada) -> Horta:
    horta =  Horta(nome=dados.nome,
                   localizacao= dados.localizacao,
                   area=dados.area,
                   capacidade_plantas=dados.capacidade_plantas,
                   tipo=dados.tipo,
                   usuario_id=usuario.id,
                   notificacao_email=dados.notificacao_email,
                   ativo=True)
    db.add(horta)
    db.commit()
    db.refresh(horta)
    return horta

def listar_hortas(db: Session, usuario: Usuario) -> list[Horta]:
    consulta = select(Horta).where(Horta.ativo.is_(True))

    if usuario.tipo_perfil == PERFIL_ADMIN:
        consulta = consulta.where(Horta.usuario_id == usuario.id)
    elif usuario.tipo_perfil == PERFIL_RESPONSAVEL:
        consulta = consulta.where(Horta.id == usuario.horta_id)

    return list(db.scalars(consulta).all())

def obter_horta(db: Session, usuario: Usuario, horta_id: int) -> Horta:
    horta = db.get(Horta, horta_id)
    if horta is None:
        raise NaoEncontrado("Horta não encontrada.")
    garantir_acesso_horta(usuario, horta)
    return horta

def calcular_ocupacao(db: Session, horta_id: int) -> int:
    total = db.scalar(
        select(func.coalesce(func.sum(Plantio.quantidade), 0))
        .where(Plantio.horta_id == horta_id)
        .where(Plantio.situacao != SITUACAO_COLHIDO)
    )
    return int(total)

def montar_resposta(db: Session, horta: Horta) -> HortaResposta:
    resposta = HortaResposta.model_validate(horta)
    resposta.ocupacao = calcular_ocupacao(db, horta.id)
    resposta.capacidade_livre = horta.capacidade_plantas - resposta.ocupacao
    return resposta

def atualizar_horta(db, usuario, horta_id, dados: HortaAtualizacao) -> Horta:
    horta = obter_horta(db, usuario, horta_id)
    for campo, valor in dados.model_dump(exclude_unset=True, exclude_none=True).items():
        setattr(horta, campo, valor)
    db.commit()
    db.refresh(horta)
    return horta

def inativar_horta(db, usuario, horta_id) -> Horta:
    horta = obter_horta(db, usuario, horta_id)
    horta.ativo = False
    db.commit()
    db.refresh(horta)
    return horta

def excluir_horta(db, usuario, horta_id) -> None:
    horta = obter_horta(db, usuario, horta_id)
    total_plantios = db.scalar(
        select(func.count()).select_from(Plantio).where(Plantio.horta_id == horta.id)
    )
    if total_plantios > 0:
        raise RegraViolada("Esta horta tem plantios vinculados e não pode ser excluída. Inative-a em vez de excluir.")
    db.delete(horta)
    db.commit()