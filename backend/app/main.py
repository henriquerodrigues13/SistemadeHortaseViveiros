from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from backend.app.core.database import SessionLocal
from backend.app.modules.auth.router import router as auth_router
from backend.app.core.config import get_settings
from backend.app.core.exceptions import *
from backend.app import models
from backend.app.core.seed import criar_root_se_nao_existir

@asynccontextmanager
async def lifespan(app: FastAPI):
    with SessionLocal() as db:
        criar_root_se_nao_existir(db)
    yield

app = FastAPI(title="Hortas e Viveiros Comunitários - API", lifespan=lifespan)
registrar_handlers(app)

app.include_router(auth_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)