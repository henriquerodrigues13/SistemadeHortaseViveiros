from types import SimpleNamespace

import pytest
from pydantic import SecretStr
from sqlalchemy import func, select

from backend.app.core import seed
from backend.app.core.security import verificar_senha
from backend.app.modules.especies.models import Especie
from backend.app.modules.hortas.models import Horta
from backend.app.modules.plantios.models import Plantio
from backend.app.modules.usuarios.models import Usuario
from backend.app.modules.viveiro.models import LoteMudas

ADM = ("adm.demo@exemplo.org", "senha-adm-demo-123")
REP = ("rep.demo@exemplo.org", "senha-rep-demo-123")


def configurar(monkeypatch, **campos):
    base = dict(
        demo_adm_nome="Administradora Demo", demo_adm_email=ADM[0],
        demo_adm_senha=SecretStr(ADM[1]), demo_rep_nome="Responsável Demo",
        demo_rep_email=REP[0], demo_rep_senha=SecretStr(REP[1]),
    )
    base.update(campos)
    monkeypatch.setattr(seed, "get_settings", lambda: SimpleNamespace(**base))


def contagens(db):
    return {
        "usuarios": db.scalar(select(func.count(Usuario.id))),
        "hortas": db.scalar(select(func.count(Horta.id))),
        "especies": db.scalar(select(func.count(Especie.id))),
        "plantios": db.scalar(select(func.count(Plantio.id))),
        "lotes": db.scalar(select(func.count(LoteMudas.id))),
    }


def test_nao_cria_nada_sem_senhas_de_demonstracao(db, monkeypatch):
    configurar(monkeypatch, demo_adm_senha=None)
    assert seed.criar_demonstracao_se_nao_existir(db) is False
    assert contagens(db)["usuarios"] == 0
    assert contagens(db)["hortas"] == 0


def test_cria_a_base_de_demonstracao(db, monkeypatch):
    configurar(monkeypatch)
    assert seed.criar_demonstracao_se_nao_existir(db) is True
    c = contagens(db)
    assert c == {"usuarios": 2, "hortas": 2, "especies": 4, "plantios": 1, "lotes": 1}
    rep = db.scalar(select(Usuario).where(Usuario.email == REP[0]))
    assert rep.tipo_perfil == "rep"
    assert verificar_senha(REP[1], rep.senha)


def test_rodar_de_novo_nao_duplica(db, monkeypatch):
    configurar(monkeypatch)
    seed.criar_demonstracao_se_nao_existir(db)
    antes = contagens(db)
    seed.criar_demonstracao_se_nao_existir(db)
    assert contagens(db) == antes


def test_responsavel_da_demonstracao_pertence_a_horta_de_demonstracao(db, monkeypatch):
    configurar(monkeypatch)
    seed.criar_demonstracao_se_nao_existir(db)
    rep = db.scalar(select(Usuario).where(Usuario.email == REP[0]))
    horta = db.scalar(select(Horta).where(Horta.nome == seed.NOME_HORTA_DEMO))
    assert rep.horta_id == horta.id
