# Plano de adaptação do front (Semeia) para consumir a API real

Projeto Integrado I · UFPA Cametá · dezembro de 2026

Este documento descreve, na ordem em que deve ser feito, como transformar o front-end atual (protótipo autônomo que guarda tudo no navegador) em um front que consome o backend FastAPI já pronto (issues BE-06 a BE-30, 441 testes passando).

**Decisão de base:** o backend está fechado e é a fonte da verdade. **O front se adapta ao backend**, e não o contrário.

**Regra de ouro: não alterar a parte visual.** O trabalho é de **lógica e dados**, e não de design.
- O layout, as cores, os componentes, as animações e a navegação do front atual devem permanecer como estão.
- Toda adaptação começa pela camada de lógica: serviços, mapeadores, tipos, estado e tratamento de erros. Se uma diferença com a API puder ser resolvida ali, **é ali que se resolve**.
- **Só em último caso** a interface muda, e apenas quando a API realmente não oferece o que a tela mostra (por exemplo, um botão "reativar horta" cuja rota não existe). Nesses casos, a mudança é a menor possível (esconder ou desativar o elemento, sem redesenhar a tela) e fica registrada na lista da seção 3.5.
- Antes de mexer em qualquer arquivo de `pages/` ou `components/`, perguntar: "dá para resolver na camada de serviços ou no mapeador?" Se sim, não mexer na tela.

---

## 1. Ponto de partida

### 1.1 O que o front é hoje
- React 19, Vite 6, TypeScript 5.8, Tailwind 4, shadcn/Radix, react-router-dom 7, react-hook-form com zod, recharts, sonner e vitest.
- `npm run build` gera `dist/`, 100% estático.
- Rotas: `/login`, `/cadastro`, `/` (painel), `/cronograma`, `/plantios`, `/colheitas`, `/alertas`, `/viveiro`, `/especies`, `/educacao`, `/hortas`, `/usuarios`, `/auditoria`.

### 1.2 O problema central
- **Todo o estado vive no `localStorage`** (`semeia_db_v2`), gerenciado por `services/store.tsx` (cerca de 1270 linhas).
- **Toda a regra de negócio está duplicada no front** (`domain/rules.ts`, cerca de 660 linhas): capacidade, estoque, cronograma, alertas, status, e-mail.
- **Senhas são conferidas no navegador** (`domain/crypto.ts`, PBKDF2).
- **Dados de demonstração** são gerados no navegador (`domain/seed.ts`).
- Existe um cliente HTTP bem feito (`services/apiClient.ts`), mas **nenhuma tela o usa**. A variável `VITE_DATA_MODE` é lida e não decide nada.

### 1.3 O que será mantido
- Todo o visual: páginas, componentes `ui/`, tema, animações.
- A classe `DomainError` e o formato de erro (`codigo`, `mensagem`, `campo`, `detalhes`), que já coincide com o do backend.
- Formatadores de data e texto de `rules.ts`.
- O conteúdo educativo e as imagens das espécies (a API não tem isso).

---

## 2. Arquitetura alvo

```
src/
  services/
    api/
      client.ts          # fetch único: base URL, token, 401, erros
      generated/         # tipos gerados do /openapi.json (não editar à mão)
      mappers/           # API <-> modelo que as telas usam (um arquivo por área)
      auth.ts  hortas.ts  especies.ts  plantios.ts  irrigacoes.ts
      colheitas.ts  alertas.ts  lotes.ts  responsaveis.ts  auditoria.ts
    session.tsx          # usuário logado, token, logout
    queries/             # hooks TanStack Query (useHortas, usePlantios, ...)
  content/
    especies-conteudo.ts # conteúdo educativo e imagens (estático, por nome popular)
  domain/
    format.ts            # só formatadores (datas, textos)
    labels.ts  types.ts  # tipos de tela e rótulos
```

Princípios:
1. **Uma única porta de saída para a rede:** `services/api/client.ts`.
2. **Tipos gerados** do OpenAPI do backend. Se a API mudar, o TypeScript acusa o erro na compilação.
3. **Mapeadores na fronteira:** a API fala em `snake_case` e valores próprios; as telas continuam com o modelo atual. Assim as 13 páginas mudam o mínimo.
4. **Sem regra de negócio no front.** Validação de campos (formato, obrigatório) pode continuar nos formulários para dar resposta rápida, mas quem decide capacidade, estoque, datas e permissões é o backend.
5. **TanStack Query** para cache, carregamento, erro e atualização das listas depois de gravar.

---

## 3. Diferenças de contrato (tabela de tradução)

### 3.1 Estrutura geral
| Tema | Front hoje | Backend | Ação |
|---|---|---|---|
| Prefixo | `/api/v1` | sem prefixo (`/auth/login`, `/hortas`...) | `VITE_API_URL` sem prefixo |
| Nomes de campo | camelCase (`nomePopular`) | snake_case (`nome_popular`) | mapeadores |
| IDs | texto (`horta-ab12`) | numéricos | converter com `String(id)` na entrada e `Number(id)` na saída |
| Datas | ISO | `AAAA-MM-DD` | manter |
| Hora de auditoria | local | UTC | converter para UTC-3 na exibição |
| Código amigável (`codigo`) | existe (ex.: HRT-001) | não existe | remover da tela ou derivar do id |

### 3.2 Valores fixos
| Campo | Front | Backend |
|---|---|---|
| Perfil | `hoot` / `admin` / `responsavel` | `root` / `adm` / `rep` |
| Situação do plantio | `em_andamento` / `colhido_parcialmente` / `colhido` | `em andamento` / `colhido parcialmente` / `colhido` (com espaços) |
| Tipo de espécie | `hortalica`, `erva_medicinal`, `frutifera`, `arvore_nativa`, `tempero` | `hortalica`, `medicinal`, `fruta`, `arvore`, `tempero`, `outro` |
| Unidade de colheita | `kg`, `macos`, `unidades`, `caixas` | `kg`, `g`, `maco`, `unidade`, `caixa` |
| Destino da colheita | `consumo_comunitario`, `doacao_familias`, `merenda_escolar`, `feira_solidaria`, `banco_sementes` | `consumo`, `venda`, `doacao`, `troca`, `outro` |
| Turno de irrigação | (não existe) | `manha`, `tarde` |
| Urgência do alerta | calculada no front | `atrasado`, `hoje`, `amanha` (vem pronta) |

**Decisão recomendada para destino da colheita:** adotar os cinco valores do backend na tela, com rótulos em português ("Consumo", "Venda", "Doação", "Troca", "Outro"). Evita mapeamento com perda de sentido.

### 3.3 Regras que mudam de significado
| Regra | Front hoje | Backend (vale este) |
|---|---|---|
| Frequência de rega | baixa = a cada 4 dias, média = a cada 2, alta = todo dia, mais "intervalo personalizado" | baixa = 1 vez a cada 2 dias, média = 1 vez por dia, alta = 2 vezes por dia (manhã e tarde) |
| Intervalo personalizado | campo `intervaloIrrigacaoDias` | **não existe** (remover do formulário de espécie) |
| Cronograma | gerado no navegador | gerado pelo backend e devolvido no `POST /plantios` |
| Capacidade da horta | calculada no front | `ocupacao` e `capacidade_livre` vêm na resposta da horta |
| Alertas | `buildUrgentAlerts` no front | `GET /alertas` já devolve `resumo`, `alertas` ordenados, `urgencia` e `texto` |
| Colheita encerra o plantio? | deduzido | o usuário responde "é a última colheita?" e o front envia `encerra_plantio` |
| Quantidade de colheita | número livre | até 2 casas decimais, enviado como número JSON |
| Quantidade de plantio, lote e doação | número | inteiro maior que zero |

### 3.4 Privacidade (LGPD)
Para quem é responsável, `usuario_id`, `usuario_nome` e `destinatario` vêm `null` quando a ação foi de outra pessoa. As telas devem tratar como opcionais e mostrar "outro usuário" (ou omitir).

### 3.5 Mudanças visuais permitidas (último caso)
Esta é a **lista fechada** de alterações de interface aceitas, porque a API não oferece o recurso. Qualquer outra mudança visual precisa ser justificada e validada antes.

| Elemento da tela | Motivo | Mudança mínima |
|---|---|---|
| Campo "intervalo de irrigação personalizado" (espécies) | a API só usa a necessidade de água | ocultar o campo |
| Botão "reativar horta" e filtro de hortas inativas | não há rota; a listagem só traz ativas | ocultar |
| Editar e remover lote de mudas | não há rotas | ocultar os botões |
| Editar e remover colheita | não há rotas | ocultar os botões |
| Logs de e-mail | o envio não está implementado | ocultar a seção |
| Troca e recuperação de senha | não há rotas | ocultar, se existirem |
| Login rápido (`quickDemoLogin`) | dependia do banco local | manter o botão, mas preencher e-mail e senha de contas de demonstração do backend |
| Código amigável (HRT-001...) | a API não tem | mostrar o id ou ocultar |
| Pergunta "É a última colheita?" | a API exige `encerra_plantio` | acrescentar uma opção simples no formulário de colheita |
| Resumo educativo, preparo do solo e dicas de irrigação (formulário de espécie) | a API não guarda esses textos; o conteúdo educativo é estático (A2.5) | ocultar os três campos no formulário |
| Opção "Outro" no tipo de espécie | a API aceita `outro` e as espécies podem ter esse tipo | acrescentar a opção nos filtros e no formulário |
| Canteiro / bancada (formulário de plantio, cartões e cronograma) | a API não tem canteiro | ocultar o campo; a linha some quando não há valor |
| Observações da colheita | a API não tem o campo | ocultar o campo no formulário de colheita |
| Destinos da colheita | a API aceita consumo, venda, doacao, troca e outro | adotar esses cinco destinos, com rótulos em português |
| Observações do lote de mudas | a API não tem o campo | ocultar o campo no cadastro do lote |
| Destinar lote para plantio (baixa manual no viveiro) | a baixa para plantio sai do lote ao criar o plantio com lote; a API não tem essa rota | ocultar a escolha de finalidade e a horta destinatária; o diálogo fica só com doação |
| Filtros de módulo da auditoria sem registro na API (colheitas, viveiro, espécies, hortas, notificações, usuários) | a API só registra plantio e irrigação | ocultar essas opções do filtro de módulo |
| Filtro por operação e paginação da auditoria | a API filtra por operação e pagina com `limite` e `deslocamento` | acrescentar o filtro de operação e os botões Anterior / Próxima |
| Botão "Restaurar dados de demonstração" (auditoria) | restaurava só o banco local | ocultar o botão |
| Perfil de quem fez a ação e prefixo do hash da senha (responsáveis) | a API não devolve esses dados | ocultar o perfil na auditoria; mostrar "hash protegido" sem prefixo |
| Painel de parâmetros operacionais (Administrador Hoot, na auditoria) | eram valores locais, sem rota na API | ocultar o painel |
| Botões "Enviar agora" e "Simular falha SMTP" (Alertas) | o envio de e-mail não está implementado (parte da seção de logs) | ocultar os botões |
| Número de regas na prévia do formulário de plantio | a regra antiga do front não bate com o backend, que gera o cronograma | mostrar só a colheita prevista (plantio + ciclo) |

Tudo o que não está nesta tabela (cores, espaçamentos, textos de interface, ordem dos itens, animações) **não deve ser tocado**.

---

## 4. Ordem de trabalho

Em todas as fases vale a regra de ouro: resolver na camada de lógica primeiro; tocar na interface só pelos itens da seção 3.5.

Cada fase termina com algo que roda e pode ser testado contra a API. Tamanho: P (pequeno), M (médio), G (grande).

### Fase 0 · Fundação (P)
- Variáveis: `VITE_API_URL` (sem prefixo). Remover `VITE_DATA_MODE` (o modo local deixa de existir).
- Instalar `@tanstack/react-query` e `openapi-typescript`. Criar o script `gen:api` que gera os tipos a partir de `<API>/openapi.json`.
- `client.ts`: base URL, `Authorization: Bearer`, corpo JSON, conversão de erro em `DomainError`.
- Tratamento do **401**: limpar a sessão e levar ao `/login` com aviso "sessão expirada".
- **Aviso de servidor acordando:** se a primeira chamada passar de alguns segundos, mostrar "Acordando o servidor, isso leva até 1 minuto" (o Render gratuito hiberna).
- Provedor do TanStack Query em `main.tsx`.
- **Pronto quando:** uma chamada de teste ao `/openapi.json` funciona e o 401 redireciona.

### Fase 1 · Login, sessão e cadastro (M)
- `POST /auth/login` guarda `access_token`; em seguida `GET /auth/eu` define perfil e menu.
- Guardar o token com a data de expiração (60 minutos). Ao abrir o app, se vencido, ir ao login.
- Mapear perfil (`root`/`adm`/`rep` para o modelo das telas).
- `CadastroAdminPage` usa `POST /auth/cadastro`. Exibir erros de campo (`campo`, lista `erros` em 422 `VALIDACAO`, 409 `CONFLITO` para e-mail repetido).
- `ProtectedRoute` e `canAccessFeature` passam a ler o perfil da sessão. Esconder o que não faz sentido: responsável não vê Usuários nem Auditoria; Root não cria hortas nem responsáveis.
- Substituir `quickDemoLogin` por botões que **preenchem** e-mail e senha de contas de demonstração criadas pelo seed do backend (seed executado na inicialização da API, combinado para o deploy no Render).
- **Pronto quando:** login, logout, expiração e cadastro de administrador funcionam; menu muda conforme o perfil.

### Fase 2 · Hortas e espécies (M)
- **Hortas:** `GET/POST /hortas`, `GET/PUT/DELETE /hortas/{id}`, `PATCH /hortas/{id}/inativar`.
  - Usar `ocupacao` e `capacidade_livre` na barra de uso.
  - `PUT` aceita atualização parcial: enviar só o que mudou.
  - `GET /hortas` lista **só ativas**: remover da tela o filtro "inativas" e o botão "reativar" (não existe rota).
  - Excluir horta com plantios devolve erro com sugestão de inativar: mostrar a `mensagem`.
- **Espécies:** `GET/POST /especies` (`?busca=`, `?incluir_inativas=`), `GET/PUT/DELETE /especies/{id}`, `PATCH /especies/{id}/inativar`.
  - Remover o campo "intervalo de irrigação personalizado".
  - Trocar a busca local por `?busca=` (já ignora acentos e maiúsculas).
  - Espécies inativas podem ser reativadas com `PUT` `ativo: true`.
- **Conteúdo educativo e imagens:** mover para `content/especies-conteudo.ts`, chaveado pelo nome popular normalizado. Espécie nova sem conteúdo mostra um texto padrão e uma imagem genérica. `EducacaoPage` e `EspecieDetailSheet` leem daí.
- Confirmar no OpenAPI quais campos da horta existem (área, localização, responsável principal, notificação por e-mail). Campos que a API não tem saem do formulário.
- **Pronto quando:** CRUD de hortas e espécies funciona com os três perfis e a página de Educação continua completa.

### Fase 3 · Plantios, cronograma e irrigações (G)
- `POST /plantios`: a resposta já traz o cronograma completo; não fazer segunda chamada.
- Capacidade excedida (422 `REGRA_DE_NEGOCIO`): mostrar `detalhes.capacidade_livre` ("restam N").
- `PATCH /plantios/{id}` (data e quantidade) e `DELETE`. Plantio com colheita não pode mudar data nem ser removido: mostrar a mensagem da API.
- Plantio com mudas: enviar `lote_mudas_id` (a quantidade sai do saldo; espécie do lote deve ser a do plantio).
- Irrigações: `POST /irrigacoes/{id}/realizar` e `DELETE` (desfazer). Só quem registrou, o administrador da horta ou o Root pode desfazer.
- `GET /hortas/{id}/cronograma` (**exige** `data_inicio` e `data_fim`, extremos incluídos) e `GET /hortas/{id}/irrigacoes`.
- `CronogramaPage`: exibir turnos manhã e tarde para espécies de alta necessidade de água.
- **Pronto quando:** registrar plantio gera o cronograma na tela, dá para marcar e desfazer irrigação, e os erros de capacidade aparecem com o número.

### Fase 4 · Colheitas e alertas (M)
- `POST /colheitas` com a pergunta "Esta é a última colheita?" enviando `encerra_plantio`.
- `GET /colheitas?plantio_id=` e `GET /colheitas/resumo` (resumo **não converte unidades**: kg e maço aparecem em linhas separadas; a tela não deve somá-las).
- **Painel e Alertas:** `GET /alertas` (`?horta_id=`) substitui `buildUrgentAlerts`. Mostrar **cor e texto juntos** (requisito RNF10). Usar `irrigacao_id` para registrar a rega direto do alerta.
- Remover edição e remoção de colheita (não existem).
- **Pronto quando:** painel, alertas e resumo de produção refletem a API e o plantio muda de situação conforme `encerra_plantio`.

### Fase 5 · Viveiro (M)
- `POST/GET /lotes-mudas` (só em hortas do tipo viveiro), `GET /lotes-mudas/{id}`.
- Doação: `POST /lotes-mudas/{id}/doacoes`. Estoque excedido: mostrar `detalhes.saldo`.
- Histórico: `GET /lotes-mudas/{id}/movimentacoes`, exibindo `saldo_apos`.
- Remover editar e remover lote. `destinatario` pode vir `null` para responsável.
- **Pronto quando:** cadastro de lote, doação e histórico funcionam e o saldo nunca aparece negativo.

### Fase 6 · Responsáveis e auditoria (M)
- Responsáveis (só administrador e Root): `POST/GET /responsaveis`, `GET/PATCH /responsaveis/{id}`. Editar só nome, telefone e horta (e-mail e perfil são ignorados). Inativar conforme o OpenAPI.
- Auditoria: `GET /auditoria` com `limite` (máximo 500) e `deslocamento`; construir paginação na tela. Converter data e hora de UTC para UTC-3. Filtros por entidade (`plantio`, `irrigacao`) e operação (`criar`, `alterar`, `remover`).
- **Pronto quando:** administrador gerencia responsáveis, responsável inativado não consegue entrar, e a auditoria pagina e mostra horário local.

### Fase 7 · Limpeza (M)
- Apagar `store.tsx`, `seed.ts`, `crypto.ts` e as regras de negócio de `rules.ts` (manter só formatadores, em `format.ts`).
- Remover tudo que não existe na API: logs de e-mail, "reativar horta", "editar lote", "editar colheita", "trocar senha", `quickDemoLogin`.
- Remover `VITE_DATA_MODE` e referências ao `localStorage` como banco.
- Ajustar os testes: remover os de regras que saíram, criar os da seção 6.
- **Pronto quando:** `npm run build` e `npm test` passam e não resta referência ao `store`.

### Fase 8 · Deploy (P)
- Front estático (Render Static Site, Cloudflare Pages, Netlify ou Vercel) com comando `npm run build`, saída `dist`, e **regra de redirecionamento de todas as rotas para `index.html`** (necessária por causa do `BrowserRouter`).
- `VITE_API_URL` apontando para o link da API no Render.
- No backend: colocar o endereço do front em `CORS_ORIGINS`.
- Conferir o fluxo completo em produção (seção 7).

---

## 5. Matriz tela, rotas da API

| Tela | Rotas usadas |
|---|---|
| Login / Cadastro | `POST /auth/login`, `GET /auth/eu`, `POST /auth/cadastro` |
| Painel | `GET /alertas`, `GET /hortas`, `GET /colheitas/resumo` |
| Hortas | `GET/POST /hortas`, `GET/PUT/DELETE /hortas/{id}`, `PATCH /hortas/{id}/inativar` |
| Espécies / Educação | `GET/POST /especies`, `GET/PUT/DELETE /especies/{id}`, `PATCH /especies/{id}/inativar` (+ conteúdo estático) |
| Plantios | `POST /plantios`, `GET/PATCH/DELETE /plantios/{id}` |
| Cronograma | `GET /hortas/{id}/cronograma`, `GET /hortas/{id}/irrigacoes`, `POST/DELETE /irrigacoes/{id}/realizar` |
| Colheitas | `POST /colheitas`, `GET /colheitas`, `GET /colheitas/resumo` |
| Alertas | `GET /alertas` |
| Viveiro | `POST/GET /lotes-mudas`, `GET /lotes-mudas/{id}`, `POST /lotes-mudas/{id}/doacoes`, `GET /lotes-mudas/{id}/movimentacoes` |
| Usuários | `POST/GET /responsaveis`, `GET/PATCH /responsaveis/{id}` |
| Auditoria | `GET /auditoria` |

Detalhes de cada campo: sempre conferir no `/docs` ou `/openapi.json` da API, que reflete o código atual.

---

## 6. Estratégia de testes

- **Mapeadores:** testes unitários com exemplos reais de resposta da API (perfil, situação, tipos, unidades, destinos, campos `null`).
- **Cliente HTTP:** testes com `fetch` simulado (token enviado, 401 limpa a sessão, erro vira `DomainError` com `campo` e `detalhes`).
- **Telas críticas:** testes de componente para login, registrar plantio (erro de capacidade), colheita com `encerra_plantio` e doação com estoque excedido.
- **Contrato:** rodar `gen:api` no CI e falhar o build se os tipos gerados mudarem sem commit.
- **Manual (roteiro de aceite):** seção 7.

---

## 7. Roteiro de aceite (ponta a ponta, com a API real)

1. Abrir o front com a API hibernada: aparece o aviso de "acordando o servidor" e depois o login funciona.
2. Entrar como administrador de demonstração; ver o menu completo.
3. Criar uma horta e uma espécie (alta necessidade de água).
4. Registrar um plantio: cronograma aparece com turnos manhã e tarde.
5. Tentar plantar acima da capacidade: aparece "restam N".
6. Marcar uma irrigação como feita e desfazer.
7. Registrar colheita parcial e depois a última (`encerra_plantio`): a capacidade da horta é liberada.
8. Criar viveiro, lote de mudas, doar mais que o saldo (erro com saldo) e doar dentro do saldo.
9. Cadastrar um responsável e entrar com ele: não vê Usuários nem Auditoria, e vê "outro usuário" nas ações alheias.
10. Abrir Auditoria como administrador e conferir horário em UTC-3.
11. Esperar o token vencer (ou apagá-lo): qualquer ação leva ao login.
12. Recarregar a página em `/plantios` no host publicado: não dá 404.

---

## 8. Riscos e cuidados

| Risco | Cuidado |
|---|---|
| Hibernação do Render deixa a primeira chamada lenta | Aviso na tela e `staleTime` no cache; tolerar até cerca de 60 s |
| Banco zera a cada hibernação (SQLite sem disco) | Seed na inicialização do backend com contas e dados de demonstração |
| Tipos gerados divergem do que as telas esperam | Mapeadores concentram a diferença; testes de mapeador |
| Funcionalidades do protótipo que a API não tem | Remover da interface, sem prometer (lista na Fase 7) |
| Fuso horário perto da meia-noite | "Hoje" e "amanhã" vêm do servidor; não recalcular no front |
| Token em `localStorage` | Aceitável numa demonstração; expira em 60 min; não guardar senha |
| Data inválida (30/02) | A API devolve 422 com `campo`; destacar o campo do formulário |

---

## 9. Checklist final

- [ ] Nenhuma tela usa `store.tsx` nem `localStorage` como banco.
- [ ] Tipos da API gerados e versionados.
- [ ] Todos os valores fixos mapeados (seção 3.2).
- [ ] Regras de negócio removidas do front (seção 3.3).
- [ ] Campos `null` de privacidade tratados em todas as telas (seção 3.4).
- [ ] 401 leva ao login; aviso de servidor acordando funciona.
- [ ] Alertas mostram cor e texto juntos.
- [ ] Funcionalidades inexistentes removidas (Fase 7).
- [ ] Aparência idêntica à do protótipo: as únicas diferenças visuais são as da seção 3.5.
- [ ] `npm run build` e `npm test` passam.
- [ ] `CORS_ORIGINS` do backend contém o endereço do front.
- [ ] Roteiro de aceite (seção 7) executado em produção.
