from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from modules.auth.router import *
from core.config import Settings
import backend.app.models
from fastapi import FastAPI
from core.exceptions import *

@asynccontextmanager
async def lifespan(app: FastAPI):
    yield

app = FastAPI(title="Hortas e Viveiros Comunitários - API")
registrar_handlers(app)

app.add_middleware(
    CORSMiddleware,
    allow_origins=Settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)