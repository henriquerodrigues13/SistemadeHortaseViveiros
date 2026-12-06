"""Envio de e-mail.

Por enquanto só existe o modo "console": o e-mail é escrito no terminal em vez
de ser enviado (EMAIL_MODO=console no .env). O envio real por SMTP ainda não foi
feito; quando for, basta implementar `_enviar_por_smtp`.
"""
from backend.app.core.config import get_settings


def enviar_email(destinatarios: list[str], assunto: str, corpo: str) -> None:
    """Envia (ou, no modo console, mostra no terminal) um e-mail.

    Lança uma exceção se o envio falhar; quem chama decide o que fazer.
    """
    if not destinatarios:
        raise ValueError("Informe ao menos um destinatário.")
    modo = get_settings().email_modo
    if modo == "console":
        _mostrar_no_terminal(destinatarios, assunto, corpo)
    else:
        _enviar_por_smtp(destinatarios, assunto, corpo)


def _mostrar_no_terminal(destinatarios: list[str], assunto: str, corpo: str) -> None:
    remetente = get_settings().email_remetente
    linha = "=" * 60
    print(
        f"\n{linha}\n"
        f"[E-MAIL - modo console, nada foi enviado]\n"
        f"De:       {remetente}\n"
        f"Para:     {', '.join(destinatarios)}\n"
        f"Assunto:  {assunto}\n"
        f"{'-' * 60}\n"
        f"{corpo}\n"
        f"{linha}\n",
        flush=True,
    )


def _enviar_por_smtp(destinatarios: list[str], assunto: str, corpo: str) -> None:
    # A fazer: usar smtplib com smtp_host, smtp_porta, smtp_usuario e smtp_senha.
    raise NotImplementedError(
        "O envio por SMTP ainda não foi implementado. Use EMAIL_MODO=console."
    )
