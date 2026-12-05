import os

# Variáveis obrigatórias do Settings, definidas ANTES de importar o app.
# Assim os testes não dependem do backend/.env de cada pessoa.
os.environ.setdefault("JWT_SECRET_KEY", "chave-de-teste-" + "x" * 40)
os.environ.setdefault("ADMIN_HOOT_NOME", "Admin Hoot Teste")
os.environ.setdefault("ADMIN_HOOT_EMAIL", "hoot@teste.com")
os.environ.setdefault("ADMIN_HOOT_SENHA", "senha-hoot-teste")

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.app import models  # noqa: F401  (registra todos os models)
from backend.app.core.database import Base
from backend.app.core.deps import get_db
from backend.app.main import app


@pytest.fixture()
def db():
    """Banco SQLite em memória, novo a cada teste. Não toca no hortas.db."""
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    sessao = sessionmaker(bind=engine, autoflush=False)()
    try:
        yield sessao
    finally:
        sessao.close()
        engine.dispose()


@pytest.fixture()
def client(db):
    """Cliente HTTP do app, usando o banco de teste no lugar do real."""
    def usar_banco_de_teste():
        # Igual ao get_db real: se a requisição falhar, desfaz a transação.
        try:
            yield db
        except Exception:
            db.rollback()
            raise

    app.dependency_overrides[get_db] = usar_banco_de_teste
    # Sem "with": assim o lifespan do app (que cria o Root no banco real) não roda.
    yield TestClient(app)
    app.dependency_overrides.clear()
