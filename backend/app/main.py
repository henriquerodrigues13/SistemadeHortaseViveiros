from fastapi import Depends
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from backend.app.core.database import SessionLocal
from backend.app.modules.alertas.router import router as alertas_router
from backend.app.modules.auditoria.router import router as auditoria_router
from backend.app.modules.auth.router import router as auth_router
from backend.app.modules.hortas.router import router as hortas_router
from backend.app.modules.usuarios.router import router as responsavel_router
from backend.app.modules.viveiro.router import router as viveiro_router
from backend.app.modules.colheitas.router import router as colheitas_router
from backend.app.modules.especies.router import router as especies_router
from backend.app.modules.plantios.irrigacoes_router import router as irrigacoes_router
from backend.app.modules.plantios.irrigacoes_router import router_hortas as irrigacoes_hortas_router
from backend.app.modules.plantios.router import router as plantios_router
from backend.app.core.config import get_settings
from backend.app.core.deps import get_usuario_atual
from backend.app.core.exceptions import *
from backend.app import models
from backend.app.core.seed import criar_demonstracao_se_nao_existir, criar_root_se_nao_existir

@asynccontextmanager
async def lifespan(app: FastAPI):
    with SessionLocal() as db:
        criar_root_se_nao_existir(db)
        criar_demonstracao_se_nao_existir(db)
    yield

app = FastAPI(title="Hortas e Viveiros Comunitários - API", lifespan=lifespan)
registrar_handlers(app)

app.include_router(auth_router)
app.include_router(hortas_router, dependencies=[Depends(get_usuario_atual)])
app.include_router(responsavel_router, dependencies=[Depends(get_usuario_atual)])
app.include_router(especies_router, dependencies=[Depends(get_usuario_atual)])
app.include_router(plantios_router, dependencies=[Depends(get_usuario_atual)])
app.include_router(irrigacoes_router, dependencies=[Depends(get_usuario_atual)])
app.include_router(irrigacoes_hortas_router, dependencies=[Depends(get_usuario_atual)])
app.include_router(auditoria_router, dependencies=[Depends(get_usuario_atual)])
app.include_router(colheitas_router, dependencies=[Depends(get_usuario_atual)])
app.include_router(alertas_router, dependencies=[Depends(get_usuario_atual)])
app.include_router(viveiro_router, dependencies=[Depends(get_usuario_atual)])

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)