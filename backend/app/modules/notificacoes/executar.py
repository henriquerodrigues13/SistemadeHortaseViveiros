"""Roda o resumo diário à mão, para ver o e-mail no terminal.

    python -m backend.app.modules.notificacoes.executar          # respeita a hora configurada
    python -m backend.app.modules.notificacoes.executar --forcar  # ignora a hora
"""
import sys

from backend.app import models  # noqa: F401  (registra todos os modelos do banco)
from backend.app.core.database import SessionLocal
from backend.app.modules.notificacoes.service import executar_resumo_diario


def main() -> None:
    forcar = "--forcar" in sys.argv
    with SessionLocal() as db:
        resultados = executar_resumo_diario(db, forcar=forcar)
    if not resultados:
        print("Nada a enviar: não há hortas com notificação ligada ou ainda não chegou a hora "
              "configurada (use --forcar para ignorar a hora).")
    for r in resultados:
        print(f"{r.horta_nome}: {r.status} "
              f"({r.tarefas_do_dia} tarefas, {r.atrasados} atrasados)")


if __name__ == "__main__":
    main()
