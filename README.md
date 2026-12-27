# AutoCerto

App de bolso para consultar o **Manual Brasileiro de Fiscalização de Trânsito (MBFT)**: as 411 fichas de fiscalização e a Parte Geral.
Funciona no celular, pode ser instalado na tela inicial e funciona sem internet depois de aberto uma vez.

## Estrutura

- `worker/index.js` — Cloudflare Worker que protege o app, valida sessões e fornece a API de autenticação e do painel do administrador
- `migrations/0001_init.sql` — esquema do banco Cloudflare D1 (`users`, `sessions`, `rate_limits`, `audit_log`)
- `public/` — arquivos do app servidos pelo Worker (`run_worker_first: true`)
  - `auth.html` — tela de acesso fechado (Entrar, Solicitar acesso por nome/e-mail/senha e configuração inicial do admin)
  - `index.html` — o app protegido (busca, fichas, Parte Geral, Estudos, Peso, Velocidade, `#admin` e `#conta`)
  - `fichas.json`, `parte-geral.json`, `estudos.json` — dados protegidos (exigem sessão aprovada)
  - `manifest.webmanifest`, `icons/` — metadados para instalar como app
  - `sw.js` — cache offline somente após o login; apaga os dados salvos se o admin bloquear/revogar o acesso
  - `_headers` — regras de cache
- `scripts/` — scripts Python (PyMuPDF) que extraíram os dados do PDF oficial

## Fonte dos dados

PDF oficial do MBFT no gov.br (Resolução Contran 985/2022, versão de jan/2023).

## App fechado e Controle de acesso (Cloudflare Workers + D1)

O AutoCerto é **fechado no servidor**: visitantes sem sessão aprovada só veem `auth.html`, e tanto o `index.html` quanto os arquivos de dados (`fichas.json`, `parte-geral.json`, `estudos.json` e imagens internas) retornam `401` se acessados sem login aprovado.

### Como funciona o fluxo
1. O usuário abre o app, toca em **Solicitar acesso** e informa **Nome completo**, **E-mail** e **Senha**. O cadastro entra como **Pendente**.
2. Somente após o **Administrador** liberar o cadastro no painel **Controle de acesso (`#admin`)** o usuário consegue entrar.
3. No painel `#admin`, o administrador pode **aprovar**, **recusar**, **bloquear imediatamente** (derrubando todas as sessões ativas na hora), **reativar**, **cadastrar e liberar usuários diretamente**, **redefinir senhas**, **promover/remover admins** e acompanhar o **histórico de ações**.
4. Depois de entrar, o app continua funcionando **offline** no celular. Assim que o aparelho volta a ter internet (ou ao reabrir a aba), a sessão é revalidada automaticamente em `/api/auth/me` — se o admin tiver bloqueado o usuário, a cópia offline é apagada na hora e o app volta para a tela de bloqueio.

### Configuração na Cloudflare (Workers + D1)

O `wrangler.jsonc` já declara o Worker (`worker/index.js`), os assets protegidos (`run_worker_first: true`) e o binding D1 `DB` (`autocerto-db`).

1. **Banco D1**:
   - No primeiro `npx wrangler deploy`, o Wrangler cria automaticamente o banco `autocerto-db` (ou você pode criá-lo manualmente no painel da Cloudflare em **Storage & Databases → D1** e vincular ao Worker `autocerto` com o nome de variável **`DB`**).
   - As tabelas são criadas automaticamente na primeira requisição (e também ficam versionadas em `migrations/0001_init.sql` caso queira rodar `npx wrangler d1 migrations apply autocerto-db --remote`).
2. **Definir o Administrador principal (recomendado antes de publicar)**:
   - No painel da Cloudflare (**Workers & Pages → autocerto → Settings → Variables and Secrets**), adicione:
     - `ADMIN_EMAIL` (Text ou Secret) — seu e-mail de administrador
     - `ADMIN_PASSWORD` (Secret) — sua senha inicial (mínimo 6 caracteres)
     - `ADMIN_NAME` *(opcional)* — seu nome exibido no app
   - Alternativa: se preferir criar o admin pela tela inicial do app, defina o secret `SETUP_KEY` na Cloudflare para exigir uma chave na tela de configuração inicial (evitando que outra pessoa crie o primeiro admin).
3. **Publicação**:
   - `npx wrangler deploy` (ou deploy automático via GitHub no Cloudflare Workers Builds).

> **Dica de segurança:** se quiser impedir também a visualização do código e dos arquivos `.json` no GitHub, altere a visibilidade do repositório para **Privado** em *Settings → Danger Zone → Change visibility*.

## Ao atualizar os dados

Depois de mudar `fichas.json`, `parte-geral.json`, `estudos.json` ou `index.html`, aumente `VERSION` em `public/sw.js`
(por exemplo de `v12` para `v13`) para os celulares baixarem a versão nova.

## Para meus estudos (bizuário)

O conteúdo da aba **Estudos** fica em `public/estudos.json`: uma lista de `secoes`, cada uma com `id`, `titulo`,
`descricao` e `itens` (`titulo` + `texto`). No texto: `**negrito**`, `==destaque==`, linhas começando com `- ` viram lista,
e códigos de ficha (ex.: 518-51) viram links.

## Minhas anotações

Tela `#notas`. As anotações (nome, assunto, observações, fotos e detalhes) ficam só no aparelho, em IndexedDB
(`autocerto-notas`), e não vão para o GitHub nem para o Cloudflare. Fotos são reduzidas para 1600 px.
Há backup e restauração em arquivo `.json` na própria tela.

## Fiscalização de velocidade

Tela `#velocidade`, no `index.html` (`VEL_PASSOS`, `VEL_OPERA`, `VEL_REGRAS`, a calculadora e a verificação do local). Fontes: CTB, MBFT e Resolução Contran 798/2020
com as mudanças da 804/2020. A operação do TruCAM vem do
nivelamento OTEVEL, sem senhas, nomes ou telas de sistemas internos. O desconto do radar e as faixas seguem o Anexo III da 798/2020.
