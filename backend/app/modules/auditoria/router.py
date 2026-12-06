from datetime import date
from typing import Literal

from backend.app.core.deps import exigir_perfil, get_db
from backend.app.modules.auditoria import service
from backend.app.modules.auditoria.schemas import RegistroAuditoria
from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_ROOT, Usuario
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

router = APIRouter(prefix="/auditoria", tags=["Auditoria"])


@router.get("", response_model=list[RegistroAuditoria])
def consultar(
    horta_id: int | None = None,
    entidade: Literal["plantio", "irrigacao"] | None = None,
    operacao: Literal["criar", "alterar", "remover"] | None = None,
    usuario_id: int | None = None,
    data_inicio: date | None = None,
    data_fim: date | None = None,
    limite: int = Query(default=100, ge=1, le=500),
    deslocamento: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(exigir_perfil(PERFIL_ADMIN, PERFIL_ROOT)),
):
    return service.consultar_auditoria(
        db, usuario, horta_id, entidade, operacao, usuario_id,
        data_inicio, data_fim, limite, deslocamento,
    )
