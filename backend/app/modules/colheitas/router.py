from datetime import date

from backend.app.core.deps import get_db, get_usuario_atual
from backend.app.modules.colheitas import service
from backend.app.modules.colheitas.schemas import ColheitaEntrada, ColheitaResposta, ResumoProducao
from backend.app.modules.usuarios.models import Usuario
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

router = APIRouter(prefix="/colheitas", tags=["Colheitas"])


@router.post("", response_model=ColheitaResposta, status_code=status.HTTP_201_CREATED)
def registrar(dados: ColheitaEntrada, db: Session = Depends(get_db),
              usuario: Usuario = Depends(get_usuario_atual)):
    return service.montar_resposta(service.registrar_colheita(db, usuario, dados), usuario)


@router.get("", response_model=list[ColheitaResposta])
def listar(plantio_id: int, db: Session = Depends(get_db),
           usuario: Usuario = Depends(get_usuario_atual)):
    return [service.montar_resposta(c, usuario)
            for c in service.listar_colheitas(db, usuario, plantio_id)]


@router.get("/resumo", response_model=list[ResumoProducao])
def resumo(data_inicio: date | None = None, data_fim: date | None = None,
           horta_id: int | None = None, db: Session = Depends(get_db),
           usuario: Usuario = Depends(get_usuario_atual)):
    return service.resumo_producao(db, usuario, data_inicio, data_fim, horta_id)
