"""Texto do resumo diário (RF21). Funções puras: só montam texto."""
from datetime import date

from backend.app.modules.alertas.schemas import Alerta

LIMITE_POR_SECAO = 20

TURNOS = {"manha": "manhã", "tarde": "tarde"}


def _data(d: date) -> str:
    return d.strftime("%d/%m/%Y")


def _linha_da_tarefa(alerta: Alerta) -> str:
    if alerta.tipo == "irrigacao":
        turno = TURNOS.get(alerta.turno or "", alerta.turno or "")
        return f"Irrigar {alerta.especie_nome} ({turno})"
    return f"Colher {alerta.especie_nome} (colheita prevista para hoje)"


def _linha_do_atraso(alerta: Alerta) -> str:
    acao = _linha_da_tarefa(alerta).split(" (colheita prevista")[0]
    return f"{acao} - {alerta.texto} (previsto para {_data(alerta.data_prevista)})"


def _secao(titulo: str, linhas: list[str]) -> str:
    if not linhas:
        return ""
    visiveis = linhas[:LIMITE_POR_SECAO]
    resto = len(linhas) - len(visiveis)
    texto = f"{titulo} ({len(linhas)}):\n" + "\n".join(f"- {linha}" for linha in visiveis)
    if resto > 0:
        texto += f"\n- ... e mais {resto}"
    return texto + "\n"


def montar_resumo_diario(
    horta_nome: str, hoje: date, tarefas_do_dia: list[Alerta], atrasados: list[Alerta]
) -> tuple[str, str]:
    """Devolve (assunto, corpo) do resumo da horta."""
    assunto = f"Resumo diário - {horta_nome} - {_data(hoje)}"
    partes = [f"Olá! Este é o resumo de hoje ({_data(hoje)}) da horta {horta_nome}.\n"]
    partes.append(_secao("Tarefas de hoje", [_linha_da_tarefa(a) for a in tarefas_do_dia]))
    partes.append(_secao("Atrasados", [_linha_do_atraso(a) for a in atrasados]))
    partes.append("Acesse o sistema para registrar o que foi feito.")
    return assunto, "\n".join(p for p in partes if p)
