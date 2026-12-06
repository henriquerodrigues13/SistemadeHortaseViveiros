"""LGPD (BE-30, RNF12): quais dados pessoais existem e quem consegue vê-los."""
import json
from datetime import timedelta

from backend.app.core.database import Base
from backend.app.main import app
from backend.app.modules.auth.schemas import CadastroAdministrador, UsuarioResposta
from backend.app.modules.usuarios.models import (
    PERFIL_ADMIN,
    PERFIL_RESPONSAVEL,
    PERFIL_ROOT,
    Usuario,
)
from backend.app.modules.usuarios.schemas import ResponsavelEntrada
from backend.tests.test_baixa_mudas import doar
from backend.tests.test_colheitas import colher
from backend.tests.test_irrigacoes import desfazer, realizar
from backend.tests.test_lotes_mudas import cadastrar as cadastrar_lote
from backend.tests.test_plantios import HOJE, criar_especie, registrar
from backend.tests.test_responsaveis import (
    cabecalho,
    criar_horta_no_banco,
    criar_usuario,
)
from sqlalchemy import inspect


def dia(n):
    return (HOJE + timedelta(days=n)).isoformat()


# ---------- 1. só nome, contato e perfil são coletados ----------

def test_usuario_guarda_so_nome_contato_e_perfil():
    colunas = {c.name for c in inspect(Usuario).columns}
    dados_pessoais = {"nome", "email", "telefone", "tipo_perfil"}
    sistema = {"id", "senha", "ativo", "horta_id"}  # não são dados pessoais coletados
    assert colunas == dados_pessoais | sistema


def test_cadastros_pedem_so_nome_contato_e_senha():
    assert set(CadastroAdministrador.model_fields) == {"nome", "email", "senha", "telefone"}
    assert set(ResponsavelEntrada.model_fields) == {
        "nome", "email", "senha", "telefone", "horta_id"}


def test_nenhuma_tabela_tem_coluna_de_dado_pessoal_alem_do_permitido():
    proibidas = ("cpf", "rg", "cnpj", "endereco", "nascimento", "idade", "genero", "sexo",
                 "foto", "ip", "latitude", "longitude", "documento", "biometria", "religiao")
    for tabela in Base.metadata.sorted_tables:
        for coluna in tabela.columns:
            nome = coluna.name.lower()
            assert not any(p == nome or nome.startswith(p + "_") or nome.endswith("_" + p)
                           for p in proibidas), f"{tabela.name}.{coluna.name}"


def test_resposta_do_usuario_nunca_traz_senha():
    assert "senha" not in UsuarioResposta.model_fields


# ---------- 2. quais rotas podem carregar dado pessoal ----------

PESSOAIS = {"email", "telefone", "usuario_nome", "usuario_id", "destinatario"}

# Cada rota que pode devolver dado pessoal precisa estar aqui, com o motivo de ser seguro.
# Uma rota nova que exponha esses campos faz este teste falhar: é preciso decidir antes.
ROTAS_COM_DADOS_PESSOAIS = {
    ("POST", "/auth/cadastro"): "devolve os dados da própria conta recém-criada",
    ("GET", "/auth/eu"): "devolve os dados de quem está logado",
    ("GET", "/responsaveis"): "só administrador e Root",
    ("POST", "/responsaveis"): "só administrador",
    ("GET", "/responsaveis/{responsavel_id}"): "só administrador e Root",
    ("PATCH", "/responsaveis/{responsavel_id}"): "só administrador e Root",
    ("GET", "/auditoria"): "só administrador e Root",
    # nome de quem agiu: só aparece para administrador, Root ou o próprio autor
    ("POST", "/colheitas"): "autor mascarado por privacidade.identificar_autor",
    ("GET", "/colheitas"): "autor mascarado por privacidade.identificar_autor",
    ("GET", "/hortas/{horta_id}/cronograma"): "autor mascarado por privacidade.identificar_autor",
    ("GET", "/hortas/{horta_id}/irrigacoes"): "autor mascarado por privacidade.identificar_autor",
    ("POST", "/irrigacoes/{irrigacao_id}/realizar"): "autor mascarado",
    ("DELETE", "/irrigacoes/{irrigacao_id}/realizar"): "autor mascarado",
    ("POST", "/plantios"): "autor mascarado",
    ("GET", "/plantios/{plantio_id}"): "autor mascarado",
    ("PATCH", "/plantios/{plantio_id}"): "autor mascarado",
    ("POST", "/lotes-mudas/{lote_id}/doacoes"): "autor e destinatário mascarados",
    ("GET", "/lotes-mudas/{lote_id}/movimentacoes"): "autor e destinatário mascarados",
}


def _campos(no, esquemas, vistos):
    achados = set()
    if not isinstance(no, dict):
        return achados
    if "$ref" in no:
        nome = no["$ref"].split("/")[-1]
        if nome in vistos:
            return achados
        vistos.add(nome)
        return _campos(esquemas[nome], esquemas, vistos)
    for chave, valor in no.get("properties", {}).items():
        achados.add(chave)
        achados |= _campos(valor, esquemas, vistos)
    for chave in ("items", "anyOf", "allOf", "oneOf"):
        valor = no.get(chave)
        for item in valor if isinstance(valor, list) else [valor] if valor else []:
            achados |= _campos(item, esquemas, vistos)
    return achados


def test_so_as_rotas_conhecidas_podem_devolver_dados_pessoais():
    spec = app.openapi()
    esquemas = spec["components"]["schemas"]
    encontradas = set()
    for caminho, operacoes in spec["paths"].items():
        for metodo, operacao in operacoes.items():
            for codigo, resposta in operacao["responses"].items():
                conteudo = resposta.get("content", {}).get("application/json")
                if codigo.startswith("2") and conteudo:
                    if _campos(conteudo["schema"], esquemas, set()) & PESSOAIS:
                        encontradas.add((metodo.upper(), caminho))
    assert encontradas == set(ROTAS_COM_DADOS_PESSOAIS)


# ---------- 3. quem não é administrador não vê dados de outros ----------

def montar(client, db):
    """Dois responsáveis na mesma horta; um deles faz as ações e o outro olha."""
    admin = criar_usuario(db, PERFIL_ADMIN, email="ana.admin@teste.com")
    admin.nome, admin.telefone = "Ana Administradora", "91911110000"
    viveiro = criar_horta_no_banco(db, admin, nome="Viveiro", tipo="viveiro")
    horta = criar_horta_no_banco(db, admin, nome="Horta", tipo="horta")
    rita = criar_usuario(db, PERFIL_RESPONSAVEL, email="rita.rep@teste.com", horta_id=horta.id)
    rita.nome, rita.telefone = "Rita Responsável", "91922220000"
    paulo = criar_usuario(db, PERFIL_RESPONSAVEL, email="paulo.rep@teste.com", horta_id=horta.id)
    paulo.nome, paulo.telefone = "Paulo Responsável", "91933330000"
    rep_viveiro = criar_usuario(db, PERFIL_RESPONSAVEL, email="vera.rep@teste.com",
                                horta_id=viveiro.id)
    rep_viveiro.nome = "Vera do Viveiro"
    db.commit()

    especie = criar_especie(db, nome="Alface", ciclo=10)
    plantio = registrar(client, admin, especie, horta, data_plantio=dia(-3)).json()
    # Rita rega; o admin colhe; Vera (do viveiro) e o admin movimentam mudas
    realizar(client, rita, plantio["irrigacoes"][0]["id"])
    colher(client, admin, plantio["id"], encerra_plantio=False)
    lote = cadastrar_lote(client, admin, viveiro, especie, quantidade=50,
                          data_producao=dia(-5)).json()
    doar(client, admin, lote["id"], quantidade=5, destinatario="Maria da Silva")
    doar(client, rep_viveiro, lote["id"], quantidade=3, destinatario="Escola Padre João")
    return dict(admin=admin, viveiro=viveiro, horta=horta, rita=rita, paulo=paulo,
                vera=rep_viveiro, plantio=plantio, lote=lote)


def consultas(c):
    """Todas as rotas de leitura que mostram o que as pessoas fizeram."""
    h, p, lote = c["horta"].id, c["plantio"]["id"], c["lote"]["id"]
    janela = {"data_inicio": dia(-30), "data_fim": dia(30)}
    return [
        (f"/plantios/{p}", {}),
        ("/colheitas", {"plantio_id": p}),
        (f"/hortas/{h}/irrigacoes", {}),
        (f"/hortas/{h}/cronograma", janela),
        (f"/lotes-mudas/{lote}/movimentacoes", {}),
        ("/alertas", {}),
        ("/hortas", {}),
        (f"/hortas/{h}", {}),
        ("/especies", {}),
        ("/colheitas/resumo", {}),
        ("/lotes-mudas", {}),
    ]


def texto_das_respostas(client, usuario, c):
    saida = []
    for url, params in consultas(c):
        r = client.get(url, params=params, headers=cabecalho(usuario))
        if r.status_code == 200:
            saida.append(json.dumps(r.json(), ensure_ascii=False))
    return "\n".join(saida)


def test_responsavel_nao_ve_nome_nem_contato_de_outros(client, db):
    c = montar(client, db)
    texto = texto_das_respostas(client, c["paulo"], c)
    for outro in ("Ana Administradora", "ana.admin@teste.com", "91911110000",
                  "Rita Responsável", "rita.rep@teste.com", "91922220000"):
        assert outro not in texto, outro
    assert "senha" not in texto


def test_responsavel_ve_o_proprio_nome_nas_acoes_que_fez(client, db):
    c = montar(client, db)
    texto = texto_das_respostas(client, c["rita"], c)
    assert "Rita Responsável" in texto
    assert "Ana Administradora" not in texto and "Paulo Responsável" not in texto


def test_irrigacao_feita_por_outro_aparece_sem_identificacao(client, db):
    c = montar(client, db)
    r = client.get(f"/plantios/{c['plantio']['id']}", headers=cabecalho(c["paulo"]))
    feita = [i for i in r.json()["irrigacoes"] if i["status"] == "realizada"]
    assert len(feita) == 1
    assert feita[0]["usuario_nome"] is None and feita[0]["usuario_id"] is None
    assert feita[0]["data_realizada"] == HOJE.isoformat()  # o fato continua visível


def test_administrador_e_root_veem_quem_fez_cada_acao(client, db):
    c = montar(client, db)
    root = criar_usuario(db, PERFIL_ROOT)
    for quem in (c["admin"], root):
        texto = texto_das_respostas(client, quem, c)
        assert "Rita Responsável" in texto and "Ana Administradora" in texto


def test_cada_rota_de_acao_mascara_o_autor(client, db):
    c = montar(client, db)
    paulo, h = c["paulo"], c["horta"].id
    historico = client.get(f"/hortas/{h}/irrigacoes", headers=cabecalho(paulo)).json()
    assert historico and all(i["usuario_nome"] is None for i in historico)
    colheitas = client.get("/colheitas", params={"plantio_id": c["plantio"]["id"]},
                           headers=cabecalho(paulo)).json()
    assert colheitas and all(x["usuario_nome"] is None and x["usuario_id"] is None
                             for x in colheitas)
    cron = client.get(f"/hortas/{h}/cronograma", headers=cabecalho(paulo),
                      params={"data_inicio": dia(-30), "data_fim": dia(30)}).json()
    assert all(e["usuario_nome"] is None for e in cron["eventos"])


def test_acoes_de_um_responsavel_na_propria_resposta(client, db):
    c = montar(client, db)
    alvo = c["plantio"]["irrigacoes"][1]["id"]
    feita = realizar(client, c["paulo"], alvo).json()
    assert feita["usuario_nome"] == "Paulo Responsável"
    desfeita = desfazer(client, c["paulo"], alvo).json()
    assert desfeita["usuario_nome"] is None and desfeita["data_realizada"] is None


# ---------- 4. destinatário das doações ----------

def test_destinatario_das_doacoes_so_para_o_autor_e_administradores(client, db):
    c = montar(client, db)
    url = f"/lotes-mudas/{c['lote']['id']}/movimentacoes"
    vera = client.get(url, headers=cabecalho(c["vera"])).json()
    por_quantidade = {m["quantidade"]: m for m in vera}
    assert por_quantidade[3]["destinatario"] == "Escola Padre João"  # doação dela
    assert por_quantidade[5]["destinatario"] is None  # doação do administrador
    assert por_quantidade[5]["usuario_nome"] is None
    admin = client.get(url, headers=cabecalho(c["admin"])).json()
    assert {m["destinatario"] for m in admin} == {"Maria da Silva", "Escola Padre João"}


def test_resposta_da_doacao_mostra_destinatario_ao_autor(client, db):
    c = montar(client, db)
    r = doar(client, c["vera"], c["lote"]["id"], quantidade=1, destinatario="Associação X")
    assert r.json()["destinatario"] == "Associação X"
    assert r.json()["usuario_nome"] == "Vera do Viveiro"


# ---------- 5. rotas de dados de usuários continuam só para administradores ----------

def test_responsavel_nao_acessa_nenhuma_rota_de_usuarios_nem_auditoria(client, db):
    c = montar(client, db)
    for usuario in (c["paulo"], c["vera"]):
        for url in ("/responsaveis", f"/responsaveis/{c['rita'].id}", "/auditoria"):
            r = client.get(url, headers=cabecalho(usuario))
            assert r.status_code == 403, url
        r = client.patch(f"/responsaveis/{c['rita'].id}", json={"nome": "X"},
                         headers=cabecalho(usuario))
        assert r.status_code == 403
        r = client.post("/responsaveis", headers=cabecalho(usuario), json={
            "nome": "Novo", "email": "n@n.com", "senha": "12345678", "horta_id": c["horta"].id})
        assert r.status_code == 403


def test_auth_eu_devolve_so_os_dados_de_quem_esta_logado(client, db):
    c = montar(client, db)
    r = client.get("/auth/eu", headers=cabecalho(c["paulo"]))
    assert r.json() == {"id": c["paulo"].id, "nome": "Paulo Responsável",
                        "email": "paulo.rep@teste.com", "telefone": "91933330000",
                        "tipo_perfil": "rep"}


def test_auditoria_do_administrador_so_das_proprias_hortas(client, db):
    montar(client, db)
    outro = criar_usuario(db, PERFIL_ADMIN, email="outro@teste.com")
    r = client.get("/auditoria", headers=cabecalho(outro))
    assert r.status_code == 200 and r.json() == []
