import logging
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core.config import get_settings
from backend.app.core.security import gerar_hash_senha
from backend.app.modules.especies import service as especies_service
from backend.app.modules.especies.models import Especie
from backend.app.modules.especies.schemas import EspecieEntrada
from backend.app.modules.hortas import service as hortas_service
from backend.app.modules.hortas.models import Horta
from backend.app.modules.hortas.schemas import HortaEntrada
from backend.app.modules.plantios import service as plantios_service
from backend.app.modules.plantios.models import Plantio
from backend.app.modules.plantios.schemas import PlantioEntrada
from backend.app.modules.usuarios import service as usuarios_service
from backend.app.modules.usuarios.models import PERFIL_ROOT
from backend.app.modules.usuarios.models import Usuario
from backend.app.modules.usuarios.service import buscar_por_email
from backend.app.modules.viveiro import service as viveiro_service
from backend.app.modules.viveiro.models import LoteMudas
from backend.app.modules.viveiro.schemas import LoteMudasEntrada

logger = logging.getLogger(__name__)

NOME_HORTA_DEMO = "Horta Comunitária Demonstração"
NOME_VIVEIRO_DEMO = "Viveiro Demonstração"

# Espécies de demonstração: (nome popular, nome científico, tipo, ciclo em dias, água, luz)
ESPECIES_DEMO = [
    ("Alface", "Lactuca sativa", "hortalica", 45, "media", "sol_pleno"),
    ("Couve", "Brassica oleracea", "hortalica", 60, "media", "sol_pleno"),
    ("Jambu", "Acmella oleracea", "hortalica", 60, "alta", "meia_sombra"),
    ("Açaí", "Euterpe oleracea", "arvore", 1825, "baixa", "sol_pleno"),
]


def criar_root_se_nao_existir(db: Session) -> None:
    settings = get_settings()
    email = settings.admin_hoot_email.strip().lower()

    if buscar_por_email(db, email) is not None:
        return

    root = Usuario(
        nome=settings.admin_hoot_nome,
        email=email,
        senha=gerar_hash_senha(settings.admin_hoot_senha.get_secret_value()),
        tipo_perfil=PERFIL_ROOT,
        ativo=True,
    )
    db.add(root)
    db.commit()


def criar_demonstracao_se_nao_existir(db: Session) -> bool:
    """Cria a base de demonstração (administradora, responsável, horta, viveiro, espécies,
    um plantio e um lote). É idempotente: rodar de novo não duplica nada.

    Só roda quando DEMO_ADM_* e DEMO_REP_* estão definidos. Sem elas, não cria contas
    com senha conhecida. Retorna True quando o seed está ligado.
    """
    settings = get_settings()
    ligado = all([
        settings.demo_adm_email, settings.demo_adm_senha,
        settings.demo_rep_email, settings.demo_rep_senha,
    ])
    if not ligado:
        logger.info("Seed de demonstração desligado: DEMO_ADM_* e DEMO_REP_* não configurados.")
        return False

    email_adm = settings.demo_adm_email.strip().lower()
    email_rep = settings.demo_rep_email.strip().lower()

    administradora = buscar_por_email(db, email_adm) or usuarios_service.criar_administrador(
        db,
        nome=settings.demo_adm_nome,
        email=email_adm,
        senha_hash=gerar_hash_senha(settings.demo_adm_senha.get_secret_value()),
        telefone=None,
    )

    horta = _horta_demo(db, administradora, NOME_HORTA_DEMO, "horta", 40)
    viveiro = _horta_demo(db, administradora, NOME_VIVEIRO_DEMO, "viveiro", 500)

    especies = {}
    for nome, cientifico, tipo, ciclo, agua, luz in ESPECIES_DEMO:
        especie = db.scalar(select(Especie).where(Especie.nome_popular == nome))
        if especie is None:
            especie = especies_service.criar_especie(db, EspecieEntrada(
                nome_popular=nome, nome_cientifico=cientifico, tipo=tipo, ciclo_dias=ciclo,
                necessidade_agua=agua, necessidade_luz=luz,
            ))
        especies[nome] = especie

    if db.scalar(select(Plantio.id).where(Plantio.horta_id == horta.id)) is None:
        plantios_service.registrar_plantio(db, administradora, PlantioEntrada(
            especie_id=especies["Couve"].id,
            horta_id=horta.id,
            data_plantio=date.today() - timedelta(days=5),
            quantidade=10,
        ))

    if db.scalar(select(LoteMudas.id).where(LoteMudas.horta_id == viveiro.id)) is None:
        viveiro_service.cadastrar_lote(db, administradora, LoteMudasEntrada(
            horta_id=viveiro.id,
            especie_id=especies["Alface"].id,
            quantidade=60,
            data_producao=date.today() - timedelta(days=10),
        ))

    if buscar_por_email(db, email_rep) is None:
        usuarios_service.criar_responsavel(
            db,
            nome=settings.demo_rep_nome,
            email=email_rep,
            senha_hash=gerar_hash_senha(settings.demo_rep_senha.get_secret_value()),
            telefone=None,
            horta_id=horta.id,
        )
    return True


def _horta_demo(db: Session, administradora: Usuario, nome: str, tipo: str, capacidade: int) -> Horta:
    existente = db.scalar(select(Horta).where(Horta.nome == nome, Horta.usuario_id == administradora.id))
    if existente is not None:
        return existente
    return hortas_service.criar_horta(db, administradora, HortaEntrada(
        nome=nome,
        localizacao="Cametá - PA",
        area=120,
        capacidade_plantas=capacidade,
        tipo=tipo,
        notificacao_email=False,
    ))
