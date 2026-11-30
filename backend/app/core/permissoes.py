from backend.app.core.exceptions import AcessoNegado
from backend.app.modules.usuarios.models import Usuario
from backend.app.modules.hortas.models import Horta
from backend.app.modules.usuarios.models import (PERFIL_ADMIN, PERFIL_ROOT, PERFIL_RESPONSAVEL)

def garantir_acesso_horta(usuario: Usuario, horta: Horta) -> None:
    if usuario.tipo_perfil == PERFIL_ROOT:
        return
    if usuario.tipo_perfil == PERFIL_ADMIN and horta.usuario_id == usuario.id:
        return
    if usuario.tipo_perfil == PERFIL_RESPONSAVEL and usuario.horta_id == horta.id:
        return
    raise AcessoNegado("Você não tem acesso a esta horta.")