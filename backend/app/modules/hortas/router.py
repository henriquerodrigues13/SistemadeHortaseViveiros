from fastapi import APIRouter, Depends, status
from backend.app.core.deps import get_db
from sqlalchemy.orm import Session
from backend.app.modules.hortas import service
from backend.app.modules.usuarios.models import Usuario, PERFIL_ADMIN, PERFIL_ROOT
from backend.app.core.deps import exigir_perfil, get_usuario_atual
from backend.app.modules.hortas.schemas import *

router = APIRouter(prefix="/hortas", tags=["Hortas"])


@router.post("", response_model=HortaResposta, status_code=status.HTTP_201_CREATED)
def criar(
    dados: HortaEntrada,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(exigir_perfil(PERFIL_ADMIN)),
):
    horta = service.criar_horta(db, usuario, dados)
    return service.montar_resposta(db, horta)


@router.get("", response_model=list[HortaResposta])
def listar(
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(get_usuario_atual),
):
    return [service.montar_resposta(db, h) for h in service.listar_hortas(db, usuario)]


@router.get("/{horta_id}", response_model=HortaResposta)
def obter(
    horta_id: int,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(get_usuario_atual),
):
    horta = service.obter_horta(db, usuario, horta_id)
    return service.montar_resposta(db, horta)


@router.put("/{horta_id}", response_model=HortaResposta)
def atualizar(
    horta_id: int,
    dados: HortaAtualizacao,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(exigir_perfil(PERFIL_ROOT, PERFIL_ADMIN)),
):
    horta = service.atualizar_horta(db, usuario, horta_id, dados)
    return service.montar_resposta(db, horta)


@router.patch("/{horta_id}/inativar", response_model=HortaResposta)
def inativar(
    horta_id: int,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(exigir_perfil(PERFIL_ROOT, PERFIL_ADMIN)),
):
    horta = service.inativar_horta(db, usuario, horta_id)
    return service.montar_resposta(db, horta)


@router.delete("/{horta_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir(
    horta_id: int,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(exigir_perfil(PERFIL_ROOT, PERFIL_ADMIN)),
):
    service.excluir_horta(db, usuario, horta_id)