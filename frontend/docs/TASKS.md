# TASKS: adaptar o front (Semeia) à API e publicar

Instruções para o agente que vai executar. Leia primeiro `PLANO_ADAPTACAO_FRONT_PARA_API.md`: ele explica o porquê de cada tarefa e traz as tabelas de tradução. Este arquivo é a lista de execução.

## Regras do agente (valem para todas as tarefas)

1. **Não alterar a parte visual.** Trabalhe na lógica (serviços, mapeadores, tipos, estado, erros). Só mexa em `pages/` ou `components/` quando a API não oferecer o recurso, e apenas pelos itens da seção 3.5 do plano. Se tiver dúvida, pergunte antes de mudar a interface.
2. **O backend é a fonte da verdade.** Não altere o backend para agradar o front, exceto nas tarefas da Parte B.
3. **Não invente contrato.** Antes de mapear um campo, confira no `/openapi.json` da API rodando. Se o campo não existir, registre em `PENDENCIAS.md` e pergunte.
4. **Uma fase por vez, um commit por fase** (mensagem em português, no formato `feat(front): fase N, descrição`). Ao fim de cada fase, rode `npm run typecheck`, `npm test` e `npm run build`; nada pode quebrar.
5. **Sem segredos no Git:** `.env` nunca vai para o repositório; mantenha o `.env.example` atualizado.
6. Ao terminar cada fase, escreva 3 a 5 linhas do que foi feito e do que ficou pendente.
7. Código e comentários seguem o estilo atual do projeto (TypeScript estrito, imports com `@/`).

## Convenção

`[ ]` pendente · `[x]` concluída. Cada tarefa tem um "Pronto quando" verificável.

---

## PARTE A: Front-end

### Fase 0 · Fundação
- [x] **A0.1** Subir o backend localmente (`uvicorn backend.app.main:app --port 8000`, migrações aplicadas, `.env` de desenvolvimento) e confirmar `/docs`.
  - Pronto quando: `GET /openapi.json` responde 200.
- [x] **A0.2** Instalar `@tanstack/react-query` e `openapi-typescript`. Criar o script `npm run gen:api` que gera `src/services/api/generated/schema.d.ts` a partir de `<VITE_API_URL>/openapi.json`.
  - Pronto quando: o arquivo é gerado e o `typecheck` passa.
- [x] **A0.3** Ajustar `.env.example`: `VITE_API_URL=http://localhost:8000` (sem `/api/v1`). Remover `VITE_DATA_MODE`.
- [x] **A0.4** Reescrever `services/apiClient.ts` como `services/api/client.ts`: base URL, `Authorization: Bearer`, JSON, erro convertido em `DomainError` (`codigo`, `mensagem`, `campo`, `detalhes`; tratar também a lista `erros` do 422 `VALIDACAO`).
- [x] **A0.5** Tratar **401**: limpar a sessão, redirecionar a `/login` com aviso de sessão expirada.
- [x] **A0.6** Aviso de "acordando o servidor" quando uma chamada passar de alguns segundos (a API no Render hiberna). Reaproveitar o `sonner` já existente.
- [x] **A0.7** Provedor do TanStack Query em `main.tsx`.
  - Pronto quando (fase): chamada de teste funciona, 401 redireciona, tipos gerados.

### Fase 1 · Login, sessão e cadastro
- [x] **A1.1** Criar `services/session.tsx`: guarda `access_token` e data de expiração (60 min); ao abrir o app, se vencido, vai ao login.
- [x] **A1.2** `services/api/auth.ts` e mapeador de usuário: `POST /auth/login`, `GET /auth/eu`, `POST /auth/cadastro`. Perfis: `root`→`hoot`, `adm`→`admin`, `rep`→`responsavel`.
- [x] **A1.3** Ligar `LoginPage` e `CadastroAdminPage` ao novo serviço, exibindo erros por campo (409 e-mail repetido, 422).
- [x] **A1.4** `ProtectedRoute` e `canAccessFeature` leem o perfil da sessão. Responsável não acessa Usuários nem Auditoria; Root não cria hortas nem responsáveis.
- [x] **A1.5** Login rápido de demonstração: manter o botão, preenchendo e-mail e senha das contas de demonstração do seed (tarefa B3).
  - Pronto quando: login, logout, expiração de token e cadastro de administrador funcionam contra a API; menu muda por perfil.

### Fase 2 · Hortas e espécies
- [x] **A2.1** `services/api/hortas.ts` + mapeador. `GET/POST /hortas`, `GET/PUT/DELETE /hortas/{id}`, `PATCH /hortas/{id}/inativar`. Usar `ocupacao` e `capacidade_livre`. `PUT` parcial: enviar só o que mudou.
- [x] **A2.2** Ligar `HortasPage`. Ocultar "reativar" e filtro de inativas (plano 3.5). Mostrar `mensagem` ao excluir horta com plantios.
- [x] **A2.3** `services/api/especies.ts` + mapeador (tipos: `erva_medicinal`→`medicinal`, `frutifera`→`fruta`, `arvore_nativa`→`arvore`). Busca via `?busca=`; `?incluir_inativas=`; reativar com `PUT ativo: true`.
- [x] **A2.4** Ligar `EspeciesPage`. Ocultar "intervalo personalizado" (plano 3.5).
- [x] **A2.5** Mover conteúdo educativo e imagens para `src/content/especies-conteudo.ts`, por nome popular normalizado, com padrão para espécie nova. `EducacaoPage` e `EspecieDetailSheet` leem de lá.
  - Pronto quando: CRUD de hortas e espécies funciona nos 3 perfis e a página de Educação segue completa.

### Fase 3 · Plantios, cronograma e irrigações
- [x] **A3.1** `services/api/plantios.ts` + mapeador (situação com espaços: `em andamento`, `colhido parcialmente`). `POST /plantios` (usa o cronograma da resposta, sem segunda chamada), `GET/PATCH/DELETE /plantios/{id}`.
- [x] **A3.2** Capacidade excedida: exibir `detalhes.capacidade_livre` na mensagem. Suporte a `lote_mudas_id`.
- [x] **A3.3** `services/api/irrigacoes.ts`: `POST/DELETE /irrigacoes/{id}/realizar`, `GET /hortas/{id}/irrigacoes`, `GET /hortas/{id}/cronograma` (sempre com `data_inicio` e `data_fim`).
- [x] **A3.4** Ligar `PlantiosPage` e `CronogramaPage`. Exibir turnos manhã e tarde para alta necessidade de água.
  - Pronto quando: registrar plantio gera o cronograma, marcar e desfazer irrigação funciona, erro de capacidade mostra o número.

### Fase 4 · Colheitas e alertas
- [x] **A4.1** `services/api/colheitas.ts`: `POST /colheitas`, `GET /colheitas?plantio_id=`, `GET /colheitas/resumo`. Unidades: `macos`→`maco`, `unidades`→`unidade`, `caixas`→`caixa`. Destinos: adotar `consumo`, `venda`, `doacao`, `troca`, `outro` com rótulos em português. Quantidade com até 2 casas, como número JSON.
- [x] **A4.2** Acrescentar ao formulário de colheita a pergunta "É a última colheita?" que envia `encerra_plantio`. Não somar unidades diferentes no resumo.
- [x] **A4.3** `services/api/alertas.ts`: `GET /alertas` (`?horta_id=`). Substituir `buildUrgentAlerts`. Painel e `AlertasPage` mostram cor **e** texto; usar `irrigacao_id` para registrar a rega.
  - Pronto quando: painel, alertas e resumo refletem a API; o plantio muda de situação conforme `encerra_plantio`.

### Fase 5 · Viveiro
- [x] **A5.1** `services/api/lotes.ts`: `POST/GET /lotes-mudas`, `GET /lotes-mudas/{id}`, `POST /lotes-mudas/{id}/doacoes`, `GET /lotes-mudas/{id}/movimentacoes` (usar `saldo_apos`).
- [x] **A5.2** Ligar `ViveiroPage`. Estoque excedido mostra `detalhes.saldo`. Ocultar editar e remover lote (plano 3.5). Tratar `destinatario` nulo.
  - Pronto quando: lote, doação e histórico funcionam e o saldo nunca aparece negativo.

### Fase 6 · Responsáveis e auditoria
- [x] **A6.1** `services/api/responsaveis.ts`: `POST/GET /responsaveis`, `GET/PATCH /responsaveis/{id}` (editar só nome, telefone e horta; inativar conforme o OpenAPI). Ligar `UsuariosPage`.
- [x] **A6.2** `services/api/auditoria.ts`: `GET /auditoria` com `limite` (máx. 500) e `deslocamento`. Paginação na `AuditoriaPage` e conversão de UTC para UTC-3 na exibição. Filtros por entidade e operação.
  - Pronto quando: administrador gerencia responsáveis, inativado não entra, auditoria pagina e mostra horário local.

### Fase 7 · Privacidade, erros e limpeza
- [x] **A7.1** Tratar `usuario_id`, `usuario_nome` e `destinatario` nulos em todas as telas ("outro usuário").
- [x] **A7.2** Revisar o tratamento de erros em todos os formulários: `campo` destaca o campo; `mensagem` é exibida como veio.
- [x] **A7.3** Apagar `services/store.tsx`, `domain/seed.ts`, `domain/crypto.ts` e as regras de negócio de `domain/rules.ts` (manter só formatadores em `domain/format.ts`). Ocultar o que a API não tem (plano 3.5).
- [x] **A7.4** Remover referências a `localStorage` como banco, `VITE_DATA_MODE` e código morto.
  - Pronto quando: `typecheck`, `test` e `build` passam e não resta import de `store`.

### Fase 8 · Testes
- [x] **A8.1** Testes dos mapeadores com respostas reais da API (perfil, situação, tipos, unidades, destinos, nulos).
- [x] **A8.2** Testes do cliente HTTP (token enviado, 401 limpa sessão, erro vira `DomainError`).
- [x] **A8.3** Testes de tela: login, plantio com erro de capacidade, colheita com `encerra_plantio`, doação com estoque excedido.
- [x] **A8.4** Remover os testes de `rules.ts` que perderam o sentido; manter os de formatadores.
- [ ] **A8.5** Executar o roteiro de aceite (seção 7 do plano) localmente e registrar o resultado. *Parcial: passos 2–10 da API executados (35/35) em banco descartável; passos de tela (1, 2, 11, 12 e a parte visual) pendentes.*
  - Pronto quando: suíte verde e roteiro cumprido.

---

## PARTE B: Backend e publicação (BE-31)

> Estas tarefas mexem no repositório do backend. Só execute depois de a Parte A estar funcionando localmente, ou em paralelo se pedido.

- [x] **B1** Remover a rota de teste `GET /auth/so-root` e seus testes. Rodar `python -m pytest backend/tests` (tudo verde).
- [x] **B2** Criar `render.yaml` (ou documentar o passo a passo do painel): serviço web Python gratuito, build `pip install -r requirements.txt` (ou equivalente), comando de início `alembic upgrade head && python -m <seed> && uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT`.
- [x] **B3** Seed de demonstração, idempotente e executado na inicialização (o banco zera a cada hibernação): 1 administrador e 1 responsável com e-mails e senhas de demonstração, 1 horta, 1 viveiro, algumas espécies (alface, couve, jambu, açaí...), 1 plantio com cronograma e 1 lote de mudas. Senhas de demonstração vêm de variáveis de ambiente, não do código.
- [x] **B4** Documentar as variáveis de ambiente do Render: `JWT_SECRET_KEY`, `ADMIN_HOOT_NOME`, `ADMIN_HOOT_EMAIL`, `ADMIN_HOOT_SENHA`, `AMBIENTE=producao`, `EMAIL_MODO=console`, `CORS_ORIGINS` (endereço do front, formato de lista JSON).
- [x] **B5** Decidir e aplicar: `POST /auth/cadastro` fica aberto na demonstração? `/docs` fica ligado? (recomendação: ambos ligados, registrando a decisão no README).
- [x] **B6** Atualizar o README do backend com a estrutura final e os comandos de deploy. Marcar os itens da issue BE-31 (#31): escolher onde publicar (Render), servidor de e-mail (modo console, fora do escopo), SQLite (dados zeram, mitigado pelo seed), API acessível por um link.

## PARTE C: Publicação do front

- [x] **C1** Site estático definido no `render.yaml` (Render Static Site): `rootDir frontend`, `npm ci && npm run build`, saída `dist`, `VITE_API_URL` e `VITE_DEMO_*` como variáveis a preencher. Falta criar o serviço no Render e preencher as variáveis.
- [x] **C2** Regra `/* → /index.html` no `render.yaml`. Confirmada só na configuração; falta testar `/plantios` recarregando em produção (C4).
- [ ] **C3** Colocar o endereço do front em `CORS_ORIGINS` no backend e reiniciar. Depende do endereço publicado.
- [ ] **C4** Rodar o roteiro de aceite (seção 7 do plano) em produção, incluindo recarregar `/plantios` sem dar 404 e testar com a API hibernada. Depende de C1 e C3 e de um navegador.
- [ ] **C5** Parcial: seção "Publicação" no README com os campos dos dois links e as contas de demonstração. Faltam os endereços reais (depois do deploy).

---

## Definição de pronto (projeto)

- [ ] Front consome a API real em todas as telas; nenhum dado vem do `localStorage`.
- [ ] Aparência idêntica à do protótipo, exceto os itens da seção 3.5 do plano.
- [ ] Testes do front e do backend passando.
- [ ] Front e API publicados, com links no README e roteiro de aceite cumprido.
- [ ] Issue BE-31 (#31) com todos os itens marcados.
