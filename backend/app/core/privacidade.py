"""Regras de privacidade das respostas (LGPD, RNF12).

Dados pessoais de outros usuários (nome e identificador de quem fez uma ação)
só aparecem para administrador e Root. Um responsável vê apenas o que ele mesmo
fez; o que foi feito por outra pessoa sai sem identificação.
"""
from backend.app.modules.usuarios.models import PERFIL_ADMIN, PERFIL_ROOT, Usuario


def pode_ver_dados_de_outros(visualizador: Usuario) -> bool:
    return visualizador.tipo_perfil in (PERFIL_ADMIN, PERFIL_ROOT)


def identificar_autor(
    visualizador: Usuario, autor_id: int | None, autor_nome: str | None
) -> tuple[int | None, str | None]:
    """(id, nome) do autor de uma ação, ou (None, None) se o visualizador não pode vê-lo."""
    if autor_id is None:
        return None, None
    if pode_ver_dados_de_outros(visualizador) or visualizador.id == autor_id:
        return autor_id, autor_nome
    return None, None
