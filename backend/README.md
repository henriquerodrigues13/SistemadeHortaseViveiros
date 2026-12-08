# API de Hortas e Viveiros Comunitários (backend)

API em FastAPI com SQLite. Atende o front em `frontend/`. A documentação viva fica em `/docs` (Swagger) e `/openapi.json`, e reflete o código atual.

## Estrutura

```
backend/
├── app/
│   ├── main.py            # cria a API, CORS, rotas e o início (Root e seed de demonstração)
│   ├── core/              # configuração, banco, segurança, permissões, seed
│   ├── modules/           # um pacote por área: auth, usuarios, hortas, especies, plantios,
│   │                      # colheitas, alertas, viveiro, auditoria, notificacoes
│   └── models.py          # registra todos os modelos para o Alembic
├── alembic/               # migrações do banco
├── tests/                 # suíte pytest (usa banco em memória, não toca no hortas.db)
└── data/                  # hortas.db (criado localmente; fora do git)
```

## Rodar localmente

Na raiz do repositório, com o ambiente virtual `.venv` criado:

```powershell
.venv\Scripts\python.exe -m alembic upgrade head      # cria/atualiza o banco
.venv\Scripts\python.exe -m uvicorn backend.app.main:app --port 8000
```

- API: http://localhost:8000 · Documentação: http://localhost:8000/docs
- Testes: `.venv\Scripts\python.exe -m pytest backend/tests -q` (não precisa da API rodando)

O arquivo `backend/.env` é lido automaticamente. Copie `.env.example` (na raiz) para `backend/.env` e preencha. Ele não vai para o git.

## Variáveis de ambiente (B4)

| Variável | Obrigatória | Para que serve |
|---|---|---|
| `JWT_SECRET_KEY` | sim | assina os tokens. Gere com `python -c "import secrets; print(secrets.token_urlsafe(32))"` |
| `JWT_ALGORITHM` | não (`HS256`) | algoritmo do token |
| `JWT_EXPIRA_MINUTOS` | não (`60`) | duração do token |
| `ADMIN_HOOT_NOME`, `ADMIN_HOOT_EMAIL`, `ADMIN_HOOT_SENHA` | sim | conta Root, criada na primeira inicialização |
| `DEMO_ADM_NOME`, `DEMO_ADM_EMAIL`, `DEMO_ADM_SENHA` | para demonstração | administradora de demonstração |
| `DEMO_REP_NOME`, `DEMO_REP_EMAIL`, `DEMO_REP_SENHA` | para demonstração | responsável de demonstração |
| `DATABASE_URL` | não | padrão `sqlite:///./data/hortas.db` |
| `AMBIENTE` | não | `desenvolvimento` ou `producao` (`producao` no Render) |
| `CORS_ORIGINS` | sim em produção | origens do front, **em lista JSON**: `["https://seu-front.onrender.com"]` |
| `EMAIL_MODO` | não (`console`) | `console` escreve no log; `smtp` envia de verdade (fora do escopo) |
| `TEMPO_RESPOSTA_MAX_SEGUNDOS`, `ALERTA_ANTECEDENCIA_DIAS`, `EMAIL_REENVIO_INTERVALO_MIN`, `EMAIL_REENVIO_MAX_TENTATIVAS` | não | parâmetros dos requisitos |

Os valores de `DEMO_*` **não** vão para o código: vêm do `.env` local ou do painel do Render. Sem as senhas de demonstração, o seed de demonstração não roda.

## O que acontece na inicialização

1. `alembic upgrade head` cria ou atualiza as tabelas (no Render, isso roda antes da API).
2. A API cria a conta Root, se ela não existir.
3. A API cria a base de demonstração, se `DEMO_*` estiver preenchido: uma administradora, um responsável, uma horta, um viveiro, quatro espécies (alface, couve, jambu e açaí), um plantio com cronograma e um lote de mudas.

Os passos 2 e 3 são **idempotentes**: reiniciar não duplica nada.

## Decisões de demonstração (B5)

- **`POST /auth/cadastro` fica aberto.** Permite que um administrador se cadastre sozinho, como a demonstração exige. Em uso real, isso deveria ser restrito.
- **`/docs` fica ligado.** A documentação não expõe dados nem segredos, e ajuda quem avalia a API.

## Publicação no Render (B2)

O arquivo `render.yaml` na raiz descreve o serviço. Passo a passo:

1. Suba o repositório no GitHub (os commits precisam estar no remoto).
2. No Render, escolha **New → Blueprint**, selecione o repositório e confirme. O Render lê o `render.yaml`.
3. Preencha as variáveis marcadas como "sync: false" no painel:
   - `ADMIN_HOOT_NOME`, `ADMIN_HOOT_EMAIL`, `ADMIN_HOOT_SENHA`
   - `DEMO_ADM_EMAIL`, `DEMO_ADM_SENHA`, `DEMO_REP_EMAIL`, `DEMO_REP_SENHA` (e `DEMO_*_NOME` se quiser outros nomes)
   - `CORS_ORIGINS`: pode começar com `["http://localhost:5173"]` e trocar pelo endereço do front quando ele existir (C3)
4. Aguarde o deploy. Abra `https://<sua-api>.onrender.com/openapi.json`: se responder, a API subiu.

O plano gratuito hiberna após um tempo sem acesso. A primeira chamada demora, e o banco SQLite é recriado (o seed devolve os dados de demonstração). Esse comportamento é esperado (BE-31).

## Checklist BE-31 (issue #31)

- [x] Onde publicar: Render (plano gratuito, Blueprint em `render.yaml`).
- [x] Servidor de e-mail: modo `console`. O envio real SMTP está fora do escopo.
- [x] SQLite: os dados zeram quando o serviço hiberna. Mitigado pelo seed de demonstração na inicialização.
- [ ] API acessível por um link público: depende do primeiro deploy (passo 4 acima).

## Testes

```powershell
.venv\Scripts\python.exe -m pytest backend/tests -q
```

Hoje são 445 testes. Eles usam SQLite em memória e não precisam de servidor.
