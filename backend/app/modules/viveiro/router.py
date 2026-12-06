from backend.app.core.deps import get_db, get_usuario_atual
from backend.app.modules.usuarios.models import Usuario
from backend.app.modules.viveiro import service
from backend.app.modules.viveiro.schemas import (
    DoacaoEntrada,
    LoteMudasEntrada,
    LoteMudasResposta,
    MovimentacaoResposta,
)
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

router = APIRouter(prefix="/lotes-mudas", tags=["Viveiro"])


@router.post("", response_model=LoteMudasResposta, status_code=status.HTTP_201_CREATED)
def cadastrar(dados: LoteMudasEntrada, db: Session = Depends(get_db),
              usuario: Usuario = Depends(get_usuario_atual)):
    return service.montar_resposta(service.cadastrar_lote(db, usuario, dados))


@router.get("", response_model=list[LoteMudasResposta])
def listar(horta_id: int | None = None, especie_id: int | None = None,
           db: Session = Depends(get_db), usuario: Usuario = Depends(get_usuario_atual)):
    lotes = service.listar_lotes(db, usuario, horta_id, especie_id)
    return [service.montar_resposta(lote) for lote in lotes]


@router.get("/{lote_id}", response_model=LoteMudasResposta)
def obter(lote_id: int, db: Session = Depends(get_db),
          usuario: Usuario = Depends(get_usuario_atual)):
    return service.montar_resposta(service.obter_lote(db, usuario, lote_id))


@router.post("/{lote_id}/doacoes", response_model=MovimentacaoResposta,
             status_code=status.HTTP_201_CREATED)
def doar(lote_id: int, dados: DoacaoEntrada, db: Session = Depends(get_db),
         usuario: Usuario = Depends(get_usuario_atual)):
    service.registrar_doacao(db, usuario, lote_id, dados)
    return service.historico_do_lote(db, usuario, lote_id)[0]


@router.get("/{lote_id}/movimentacoes", response_model=list[MovimentacaoResposta])
def historico(lote_id: int, db: Session = Depends(get_db),
              usuario: Usuario = Depends(get_usuario_atual)):
    return service.historico_do_lote(db, usuario, lote_id)
