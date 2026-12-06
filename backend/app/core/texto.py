import unicodedata


def normalizar(texto: str | None) -> str:
    """Minúsculas, sem acentos e com espaços simples. Usado nas buscas."""
    if not texto:
        return ""
    sem_acento = "".join(
        c for c in unicodedata.normalize("NFKD", texto) if not unicodedata.combining(c)
    )
    return " ".join(sem_acento.casefold().split())
