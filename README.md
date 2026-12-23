# AutoCerto

App de bolso para consultar o **Manual Brasileiro de Fiscalização de Trânsito (MBFT)**: as 411 fichas de fiscalização e a Parte Geral.
Funciona no celular, pode ser instalado na tela inicial e funciona sem internet depois de aberto uma vez.

## Estrutura

- `public/` — o site publicado (é esta pasta que o Cloudflare Pages serve)
  - `index.html` — o app inteiro (tela, busca, fichas, Parte Geral)
  - `fichas.json` — as 411 fichas
  - `parte-geral.json` — o texto da Parte Geral
  - `manifest.webmanifest`, `icons/` — o que permite instalar como app
  - `sw.js` — guarda os arquivos no celular para funcionar offline
  - `_headers` — regras de cache do Cloudflare
- `scripts/` — scripts Python (PyMuPDF) que extraíram os dados do PDF oficial

## Fonte dos dados

PDF oficial do MBFT no gov.br (Resolução Contran 985/2022, versão de jan/2023).

## Publicação (Cloudflare)

Cloudflare Workers: o `wrangler.jsonc` já aponta para `public/` (comando de deploy `npx wrangler deploy`, build vazio).

Ou, se usar Cloudflare Pages:

- Framework preset: **None**
- Build command: *(vazio)*
- Build output directory: `public`

## Ao atualizar os dados

Depois de mudar `fichas.json`, `parte-geral.json` ou `index.html`, aumente `VERSION` em `public/sw.js`
(por exemplo de `v1` para `v2`) para os celulares baixarem a versão nova.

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
