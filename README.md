# Sistema de Hortas e Viveiros Comunitários

Projeto integrado (FASI/UFPA, Cametá). Frontend em React (`frontend/`) e API em FastAPI (`backend/`).

- Backend, rodar localmente e publicar no Render: [backend/README.md](backend/README.md)
- Front: [frontend/](frontend/) (`npm install`, `npm run dev`, `npm test`)

## Publicação

- Front (site, Vercel): `PREENCHER_APÓS_DEPLOY`
- API (FastAPI): [https://hortas-viveiros-api.onrender.com](https://hortas-viveiros-api.onrender.com) (documentação interativa em `/docs`)

Contas de demonstração (e-mail e senha ficam nas variáveis de ambiente do Render, não neste arquivo). Cada uma aparece como botão de acesso rápido na tela de login do front:

- Administrador Hoot (root): variáveis `ADMIN_HOOT_EMAIL` / `ADMIN_HOOT_SENHA` na API e `VITE_DEMO_ROOT_EMAIL` / `VITE_DEMO_ROOT_SENHA` no front.
- Administrador: variáveis `DEMO_ADM_EMAIL` / `DEMO_ADM_SENHA` na API e `VITE_DEMO_ADM_EMAIL` / `VITE_DEMO_ADM_SENHA` no front.
- Responsável: variáveis `DEMO_REP_EMAIL` / `DEMO_REP_SENHA` na API e `VITE_DEMO_REP_EMAIL` / `VITE_DEMO_REP_SENHA` no front.

Os botões de acesso rápido só funcionam se as variáveis `VITE_DEMO_*` do front estiverem iguais às da API.

O deploy da API usa o `render.yaml` da raiz (Blueprint do Render). O front fica na Vercel, com a configuração em `frontend/vercel.json` (reescrita de rotas para `/index.html`).
