from backend.app.core.deps import exigir_perfil, get_db, get_usuario_atual
from backend.app.modules.especies import service
from backend.app.modules.especies.schemas import (
    EspecieAtualizacao,
    EspecieEntrada,
    EspecieResposta,
)
from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_ROOT, Usuario
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

router = APIRouter(prefix="/especies", tags=["Espécies"])

gestor = exigir_perfil(PERFIL_ROOT, PERFIL_ADMIN)


@router.post("", response_model=EspecieResposta, status_code=status.HTTP_201_CREATED)
def criar(dados: EspecieEntrada, db: Session = Depends(get_db),
          _: Usuario = Depends(gestor)):
    return service.criar_especie(db, dados)


@router.get("", response_model=list[EspecieResposta])
def listar(incluir_inativas: bool = False, busca: str | None = Query(default=None, max_length=100),
           db: Session = Depends(get_db),
           _: Usuario = Depends(get_usuario_atual)):
    return service.listar_especies(db, incluir_inativas, busca)


@router.get("/{especie_id}", response_model=EspecieResposta)
def obter(especie_id: int, db: Session = Depends(get_db),
          _: Usuario = Depends(get_usuario_atual)):
    return service.obter_especie(db, especie_id)


@router.put("/{especie_id}", response_model=EspecieResposta)
def atualizar(especie_id: int, dados: EspecieAtualizacao, db: Session = Depends(get_db),
              _: Usuario = Depends(gestor)):
    return service.atualizar_especie(db, especie_id, dados)


@router.patch("/{especie_id}/inativar", response_model=EspecieResposta)
def inativar(especie_id: int, db: Session = Depends(get_db),
             _: Usuario = Depends(gestor)):
    return service.inativar_especie(db, especie_id)


@router.delete("/{especie_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir(especie_id: int, db: Session = Depends(get_db),
            _: Usuario = Depends(gestor)):
    service.excluir_especie(db, especie_id)
