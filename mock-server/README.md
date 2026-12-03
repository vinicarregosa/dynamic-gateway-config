# mock-server

API simulada que serve os plugins (com os metadados dos campos usados pela tela), os gateways e os backends. Usa só módulos nativos do Node.js, então não há `npm install`.

```bash
node server.mjs                # http://localhost:3001
PORT=4000 node server.mjs      # outra porta
node --test                    # 288 testes: validações, simulação, auditoria e servidor (ver Testes)
```

Este mock é a especificação executável do contrato da API: os dados ficam em memória e são recriados a cada início do processo.

Para a leitura rápida do que é **fato do swagger** e o que é **hipótese do mock**, veja [Simulação](#simulação-hipóteses-do-mock) e [Auditoria](#auditoria).

## Endpoints

### Plugins

| Pedido | Resposta |
|---|---|
| `GET /plugins` | `200` com a lista de plugins: `[{ "id": "kong", "name": "Kong" }, ...]` |
| `GET /plugins/{id}/attributes` | `200` com `{ "attributes": [...] }`; `404` se o `id` não existir |

### Gateways (`/v1/gateways`)

Nomes e restrições dos campos seguem o `swagger_gateway.json` do mentor (`GatewayCreateDTO`, `GatewayUpdateDTO`, `GatewayResponseDTO`).

| Pedido | Resposta |
|---|---|
| `GET /v1/gateways` | `200` com um array de gateways |
| `GET /v1/gateways/{id}` | `200` com o gateway; `404` se não existir |
| `POST /v1/gateways` | `200` com o gateway criado (o swagger usa 200, não 201); `400` se inválido. O `id` é sequencial |
| `PUT /v1/gateways/{id}` | `200` com o gateway atualizado; `400` se inválido; `404` se não existir |
| `DELETE /v1/gateways/{id}` | `200` sem corpo; `404` se não existir |
| `PATCH /v1/gateways/{id}/ativar` | `200` com o gateway com `ativo: true` |
| `PATCH /v1/gateways/{id}/desativar` | `200` com o gateway com `ativo: false` |
| `GET /v1/gateways/{id}/versao` | `200` com `GatewayVersionDTO`; `404` se o gateway não existir |
| `GET /v1/gateways/{id}/status` | `200` com `GatewayHealthStatusDTO` (status agregado dos backends); `404` |
| `GET /v1/gateways/{id}/pipelines` | `200` com `GitLabPipelineDTO[]` (lista vazia se não houver); `404` |
| `GET /v1/gateways/{id}/pipeline/status?pipelineId=` | `200` com `GitLabPipelineDTO` e **avança o pipeline um passo**. `pipelineId` é opcional (sem ele vale o pipeline mais recente do gateway); `400` se não for inteiro; `404` se o gateway não existir ou se o pipeline não for dele |
| `GET /v1/gateways/{id}/endpoints/contagem` | `200` com `GatewayEndpointCountDTO`; `404` |

No PUT o servidor faz um merge raso: `{ ...atual, ...corpo, id }`. Cada campo enviado substitui o campo inteiro, inclusive `configuracao`.

O campo `backends` da resposta não é guardado: é montado a cada leitura a partir de `backendIds`, com `{ id, descricao, status, baseUrl }` de cada backend. Um `backendId` que não existe em `backends` gera `400` no POST/PUT. Se um gateway guardado ainda trouxer um `backendId` que não existe (dado antigo ou editado à mão), a leitura o **ignora** em `backends` (o id continua em `backendIds`), em vez de responder `500`.

O mock **não aplica valor padrão a `ativo`**: um `POST` sem `ativo` guarda o gateway sem o campo (a tela o mostra como "Inativo"). `ativar` e `desativar` o definem.

### Backends (`/v1/backends`)

| Pedido | Resposta |
|---|---|
| `GET /v1/backends` | `200` com uma página (`PageBackendResponseDTO`) |
| `GET /v1/backends/{id}` | `200` com o backend; `404` se não existir |
| `POST /v1/backends` | `200` com o backend criado (`BackendResponseDTO`); `400` se inválido. O `id` é sequencial |
| `PUT /v1/backends/{id}` | `200` com o backend atualizado; `400` se inválido; `404` |
| `DELETE /v1/backends/{id}` | `200` sem corpo; `404`. Remove o id de `backendIds` dos gateways |
| `POST /v1/backends/{id}/verificar` | `200` com `BackendHealthStatusDTO`; grava o resultado no backend; `404` |
| `GET /v1/backends/{id}/status` | `200` com `BackendHealthStatusDTO`, só leitura; `404` |
| `POST /v1/backends/{id}/runpipe?ref=main` | `200` com o `GitLabPipelineDTO` criado (`created`); `400` se `ref=` vier vazio; `404` |
| `GET /v1/backends/{id}/statuspipe` | `200` com o pipeline mais recente e **avança um passo**; `404` se o backend ou o pipeline não existir |
| `GET /v1/backends/{id}/versao` | `200` `text/plain` com a versão (texto puro, sem JSON); `404` |
| `GET /v1/backends/{id}/versao/validar` | `200` com `BackendVersionValidationDTO`; `404` |
| `GET /v1/backends/{id}/db/status` | `200` com `BackendDbStatusDTO`; `404` |
| `GET /v1/backends/{id}/apis/contagem` | `200` com `BackendApiCountDTO`; `404` |

Parâmetros do `GET /v1/backends`:

- `page`: número da página, começando em 0 (padrão 0).
- `size`: itens por página (padrão 10).
- `ambiente`: filtra por `DEV`, `HML` ou `PRD`.
- `status`: filtra por `UP`, `DOWN`, `DEGRADED` ou `UNKNOWN`.

`page` negativo ou `size` menor que 1 geram `400`. O valor vem de `Number(...)`, então `?size=` vazio vira 0 e gera `400`, enquanto `?page=` vazio vira página 0. A resposta traz `totalElements`, `totalPages`, `size`, `content`, `number`, `numberOfElements`, `first`, `last` e `empty`. Os campos `sort` e `pageable` do swagger não são devolvidos.

No PUT o servidor também faz merge raso (`{ ...atual, ...corpo, id }`). O `POST` e o `PUT` de backend são validados (ver [Validação de backend](#validação-de-backend-post-e-put)).

Um `{id}` que não existe ou não é número responde `404` ("Gateway não encontrado" ou "Backend não encontrado") em todas as rotas com `{id}`. O swagger só documenta o `200`: todo `400` e `404` do mock segue o formato dos erros e é suposição.

As rotas do swagger no singular (`/v1/backend...`) **não existem** neste mock: são duplicatas das rotas no plural.

### Auditoria (`/v1/auditoria`)

| Pedido | Resposta |
|---|---|
| `GET /v1/auditoria/gateways/{id}` | `200` com a lista de registros do gateway, do mais recente para o mais antigo |
| `GET /v1/auditoria/backends/{id}` | `200` com a lista de registros do backend, do mais recente para o mais antigo |

`404` só quando a entidade não existe **e** nunca teve registro. Uma entidade já excluída continua devolvendo `200` com o histórico. Uma entidade que existe mas nunca mudou devolve `200` com `[]`. Detalhes em [Auditoria](#auditoria).

### Outros

| Pedido | Resposta |
|---|---|
| `GET /health` | `200` com `{ "status": "UP", "timestamp": "..." }` |
| `OPTIONS` (qualquer caminho) | `204` com os cabeçalhos de CORS |
| Qualquer outro | `404` |

## Formato dos erros

```json
{
  "status": 400,
  "message": "Dados inválidos",
  "timestamp": "2026-12-03T19:43:57Z",
  "errors": [
    { "campo": "configuracao.environment", "mensagem": "Deve ser um destes valores: development, production" }
  ]
}
```

`status`, `message` e `timestamp` aparecem em todo erro. `errors` só aparece em erro de validação. O formato de `errors` é uma hipótese: o swagger não define o corpo de erro.

## Dados

Ficam em `data/`:

- `plugins.json` e um arquivo por plugin em `data/attributes/`. Para incluir um plugin, basta adicioná-lo a `plugins.json` e criar `data/attributes/{id}.json`.
- `gateways.json`, `backends.json` e `pipelines.json`: dados iniciais. São carregados em memória na subida, e o que for criado, alterado ou apagado vale só até reiniciar o servidor. Os arquivos nunca são reescritos.
- `versoes-gitlab.json`: a versão de cada projeto do GitLab, pelo `gitlabId` (`{"101":"1.4.2", ...}`). É estático: nenhuma rota o altera.

Em `gateways.json` o campo `backends` não existe, porque é derivado de `backendIds`. O gateway 1 usa o plugin `kong`, o 2 usa `3scale` e o 3 não tem plugin.

Em `pipelines.json` (um pipeline é de um projeto do GitLab, ligado pelo `projectId`; o do gateway é o `gitlabId` dele, o do backend também):

| Projeto | Dono | Pipelines |
|---|---|---|
| 101 | Gateway 1 | id 1 `success`, id 2 `running` |
| 102 | Gateway 2 | id 3 `success` |
| 103 | Gateway 3 | nenhum |
| 201 | Backend 1 | id 4 `success` |
| 202 | Backend 2 | nenhum |
| 203 | Backend 3 (status `DOWN`) | id 5 `failed` |

`versoes-gitlab.json` tem os projetos 101, 201, 202 e 203. O backend 3 tem `3.0.0` na entidade e `3.0.1` no GitLab, para mostrar versões discordantes. Os gateways 2 e 3 (projetos 102 e 103) ficam sem versão no arquivo.

## Simulação (hipóteses do mock)

O swagger define só o **formato** das respostas, não como cada valor é calculado. Tudo abaixo é **HIPÓTESE** do mock (as regras ficam em `simulacao.mjs`, funções puras):

**Fato do swagger:** `/v1/backends/{id}/versao` responde `string` pura (por isso `text/plain`; no Angular, `responseType: 'text'`); `GatewayHealthStatusDTO` tem `totalUp`, `totalDown` e `totalUnknown`, sem contador de `DEGRADED`; `dataUltimaVerificacao` do `BackendUpdateDTO` tem `maxLength 20`; `GitLabPipelineDTO.status` é texto livre; não existe `runpipe` de gateway.

| Rota | Regra do mock |
|---|---|
| `gateways/{id}/versao` | `versaoGitlab` vem de `versoes-gitlab.json` pelo `gitlabId` do gateway; sem entrada, `0.0.0` |
| `gateways/{id}/status` | Usa o `ultimoStatus` de cada backend vinculado (sem o campo, `UNKNOWN`). `statusAgregado`: sem backends ou todos `UNKNOWN` dá `UNKNOWN`; todos `UP` dá `UP`; todos `DOWN` dá `DOWN`; qualquer outro caso (inclusive só `DEGRADED`) dá `DEGRADED`. O campo `ativo` aparece mas **não** altera o agregado. Como `DEGRADED` não tem contador, `totalUp + totalDown + totalUnknown` pode ser menor que `totalBackends` |
| `gateways/{id}/pipelines` | Pipelines cujo `projectId` é o `gitlabId` do gateway, do `id` maior para o menor. Não altera nada |
| `gateways/{id}/endpoints/contagem` | `totalBackends` é o número de `backendIds` que existem; `fonte` é `backends vinculados (simulado)` |
| `backends/{id}/verificar` | O resultado é o `status` do backend. Só se `status` for `UNKNOWN`, vira `UP` quando `urlHealthCheck` começa com `http://` ou `https://`, e `DOWN` no resto. Grava `status` e `ultimoStatus` com o resultado, `dataUltimaVerificacao` com a hora atual e `detalhesErro`: `DOWN` dá "Falha simulada: servidor fora do ar", `DEGRADED` dá "Resposta lenta simulada", os outros dão "" |
| `backends/{id}/status` | Só leitura: `ultimoStatus` (sem o campo, `UNKNOWN`) |
| `backends/{id}/runpipe` | Cria um pipeline `created` para o projeto `gitlabId` do backend. `ref` ausente vale `main`; `ref=` vazio dá `400` |
| `backends/{id}/versao` | A versão do GitLab (`versoes-gitlab.json`); sem entrada, a `versao` da entidade. O swagger não diz qual das duas |
| `backends/{id}/versao/validar` | `versaoEntidade` é a `versao` do backend, `versaoGitlab` é a mesma da rota `/versao`, e `versoesConcordam` compara as duas |
| `backends/{id}/db/status` | `urlConsultada` é `baseUrl + "/health/db"`; `status` copia o `status` do backend; `detalhes` é um texto fixo por status; `dataConsulta` é a hora atual |
| `backends/{id}/apis/contagem` | `urlConsultada` é `baseUrl + "/v3/api-docs"`; `totalEndpoints = 2 + 3 * id`; `totalOperacoes = 2 * totalEndpoints`; `fonte` é `OpenAPI (simulado)` |

**Pipelines.** Cada consulta de status (`backends/{id}/statuspipe` e `gateways/{id}/pipeline/status`) **responde com o estado atual do pipeline e depois o avança um passo**: `created`, `running`, `success`. Por isso `runpipe` seguido de três `statuspipe` mostra `created`, `running`, `success`. O último passo é `failed` se o backend do projeto tem `status: "DOWN"` (conferido no momento do passo); no pipeline de gateway é sempre `success`. `success` e `failed` são finais: não mudam mais, nem o `updatedAt`. **Ou seja, um `GET` aqui tem efeito colateral**, o que uma API real não faria.

Campos de um pipeline novo: `id` sequencial em todos os projetos; `iid` sequencial dentro do projeto; `projectId` é o `gitlabId` do backend; `source` é `api`; `ref` é o recebido; `sha` é o `id` em hexadecimal com zeros à esquerda até 40 caracteres; `name` é `Deploy <nome do backend>`; `webUrl` é `https://gitlab.exemplo.local/projeto/<projectId>/-/pipelines/<id>`; `createdAt` e `updatedAt` têm 20 caracteres.

**Timestamps.** Todo timestamp gerado pelo mock tem 20 caracteres (`2026-12-03T10:00:00Z`, sem milissegundos), porque o `BackendUpdateDTO` limita `dataUltimaVerificacao` a 20. Vale também para o `timestamp` dos erros e do `/health`. Um valor que o cliente envia no `POST` (sem limite no `BackendCreateDTO`) é guardado como veio.

**Backend sem `ultimoStatus` no `POST`:** o mock grava `UNKNOWN`; `detalhesErro` começa `""` e `dataUltimaVerificacao` começa na hora da criação.

## Auditoria

O swagger só diz que a auditoria é uma lista de objetos livres: o formato abaixo é **HIPÓTESE**. A lista fica em memória, começa vazia e zera ao reiniciar o mock. Cada item:

```json
{ "id": 7, "entidade": "BACKEND", "entidadeId": 2, "acao": "EXECUTAR_PIPELINE",
  "usuario": "poc-mock", "dataHora": "2026-12-03T19:43:57Z", "detalhes": "Pipeline 6 na ref dev" }
```

- `usuario` é sempre `poc-mock`: o mock não tem login (Keycloak está fora do escopo da POC, ADR-GW-07).
- Gateway: `CRIAR`, `ATUALIZAR`, `EXCLUIR`, `ATIVAR`, `DESATIVAR`. Backend: `CRIAR`, `ATUALIZAR`, `EXCLUIR`, `VERIFICAR`, `EXECUTAR_PIPELINE`. Toda mutação que o servidor aceita (resposta `200`) registra uma ação; pedido recusado (`400` ou `404`) não registra.
- `detalhes` é texto. No `ATUALIZAR` lista os campos enviados, na ordem do swagger (`Campos: nome, rateLimit`; sem nenhum campo conhecido, `Campos: nenhum`).
- Ao excluir um backend, cada gateway que o vinculava perde o id em `backendIds` e ganha um `ATUALIZAR` ("Backend 2 removido de backendIds (backend excluído)"). Isso é decisão do mock; o swagger não diz nada.
- A ordem é a de registro (`unshift`), não a da data: duas ações no mesmo segundo ficam na ordem certa.

## Validação de backend (POST e PUT)

A regra fica em `validacao-backend.mjs` (`validarBackend`, função pura, mesmo estilo de `validarGateway`). Os campos vêm do `BackendCreateDTO` e `BackendUpdateDTO` do swagger (18 campos); `id` e `gatewayId` do corpo são ignorados.

- No POST são obrigatórios (basta existir; `""` vale, porque o swagger tem `minLength 0`): `nome`, `descricao`, `versao`, `gitlabId`, `status`, `ambiente`, `responsavel`, `baseUrl`, `urlRepo`, `urlDocumentacao`, `urlLogs`, `urlHealthCheck`, `apiNumero`, `stack`, `techTags`. No PUT nenhum é obrigatório, mas os enviados seguem as mesmas regras.
- `nome` até 100; `descricao`, `baseUrl`, `urlRepo`, `urlDocumentacao`, `urlLogs` e `urlHealthCheck` até 255; `versao` e `responsavel` até 20; `dataUltimaVerificacao` até 20 **só no PUT** (no `BackendCreateDTO` não há limite).
- `status` e `ultimoStatus`: `UP`, `DOWN`, `DEGRADED` ou `UNKNOWN`. `ambiente`: `DEV`, `HML` ou `PRD`. `gitlabId`: inteiro. `stack` e `techTags`: lista de textos. `apiNumero`, `detalhesErro` e `dataUltimaVerificacao`: texto.
- O formato das URLs não é conferido (o swagger só tem `maxLength`). Campo opcional com `null` é rejeitado, como no gateway.
- Corpo que não é objeto: `400` com `errors: [{ campo: "corpo", mensagem: "Envie um objeto JSON" }]`.

## Validação (POST e PUT de gateway)

A regra fica em `validacao.mjs`, uma função pura (`validarGateway`) testada em `validacao.test.mjs` (26 testes). O `server.test.mjs` cobre o lado HTTP: ver [Testes](#testes).

**Campos comuns**, conforme o swagger:

- No POST, `nome`, `contextPath` e `backendIds` são obrigatórios. No PUT todos são opcionais, mas os enviados seguem as mesmas regras.
- `porta`: texto com exatamente 4 caracteres.
- `tentativasRetentativa`: inteiro de 0 a 10.
- `rateLimit`: inteiro de 1 a 10000.
- `enderecoIp`: o regex do swagger.
- `nome` até 100 caracteres; `contextPath` e `host` até 150; `descricao`, `urlMetricas`, `urlExterna` e `urlInterna` até 255; cada item de `tags` até 100.
- Campos fora do swagger (como `id` e `backends`) são ignorados.

**`plugin` e `configuracao`** não existem no swagger. São campos aditivos e opcionais, uma hipótese a validar com a equipe da API.

- `plugin` ausente é aceito. `plugin` que não está em `plugins.json` é erro.
- `configuracao` sem `plugin` é erro.
- A `configuracao` é conferida contra `data/attributes/{plugin}.json`:
  - chave que não está em `attributes` é erro;
  - atributo ausente recebe o `default` (o contrato não tem `required`);
  - `type: "url"` aceita texto vazio ou uma URL `http`/`https` válida;
  - `type: "select"` exige um valor de `values`;
  - tipo desconhecido aceita só texto.
- No POST com `plugin` e sem `configuracao`, todos os atributos recebem o `default`.
- No PUT, `plugin` diferente do armazenado é erro (trocar de provedor está fora de escopo). Se o gateway não tinha `plugin`, a mensagem é "Este gateway não tem provedor; atribuir um provedor depois do cadastro não é suportado"; se tinha outro, "Não é possível trocar o plugin de um gateway existente". As duas respondem `400`. Sem `plugin` no corpo, vale o armazenado. `configuracao` enviada substitui o bloco inteiro; se não for enviada, o bloco não muda.

## Testes

`node --test` roda 288 testes, sem dependências (`node:test` e o `fetch` do Node):

| Arquivo | Testes | O que cobre |
|---|---|---|
| `validacao.test.mjs` | 26 | A função `validarGateway`, sem rede: campos comuns, `plugin`, `configuracao`, POST e PUT |
| `validacao-backend.test.mjs` | 64 | A função `validarBackend`: um teste por campo obrigatório, por limite de tamanho e por enum, tipos, POST e PUT |
| `simulacao.test.mjs` | 41 | As funções puras da simulação: status agregado em todas as combinações, verificação, avanço do pipeline (inclusive `failed`), pipeline novo, contagem |
| `auditoria.test.mjs` | 11 | O histórico em memória: formato do item, ordem mais recente primeiro, separação por entidade |
| `server.test.mjs` | 146 | O servidor de verdade: sobe `server.mjs` como processo filho numa porta livre e faz pedidos HTTP. Erros `400` e `404`, `DELETE` e `PATCH`, `POST`/`PUT`/`DELETE` de backend, todas as rotas de leitura e ação, auditoria, paginação, filtros, CORS, e a leitura de um gateway com `backendId` inexistente (esta usa uma cópia temporária de `data/`) |

Os testes de rotas que alteram dados criam as próprias entidades; os de leitura usam um servidor próprio, sem alterações. Como os dados ficam em memória e os arquivos de `data/` nunca são reescritos, os testes não alteram o repositório. O processo filho é encerrado ao fim de cada grupo de testes.

## O que ficou de fora

Do swagger, não existem neste mock só as rotas no singular (`/v1/backend...` e `/v1/auditoria/backend/{id}`), que duplicam as do plural. O swagger também não tem `runpipe` de gateway: pipelines de gateway só podem ser lidos.

## Exemplos com `curl`

```bash
curl -i http://localhost:3001/plugins
curl -i http://localhost:3001/v1/gateways
curl -i "http://localhost:3001/v1/backends?page=0&size=2"
curl -i -X POST http://localhost:3001/v1/gateways \
  -H 'Content-Type: application/json' \
  -d '{"nome":"x","contextPath":"/x","backendIds":[1],"plugin":"kong","configuracao":{"environment":"production"}}'

# Um pipeline andando: repita o GET e veja created, running, success (depois disso, continua em success)
curl -s -X POST "http://localhost:3001/v1/backends/2/runpipe?ref=dev"
curl -s http://localhost:3001/v1/backends/2/statuspipe

# Versão do backend: texto puro, não JSON
curl -i http://localhost:3001/v1/backends/3/versao

# Histórico de auditoria do backend 2
curl -s http://localhost:3001/v1/auditoria/backends/2
```

## CORS

O CORS está aberto (`Access-Control-Allow-Origin: *`), o que serve ao desenvolvimento local, mas não à produção.

## Limitações

- Sem autenticação: o cabeçalho `Authorization` é permitido em CORS, mas nunca conferido.
- Sem persistência: os dados voltam ao estado inicial ao reiniciar.
- `backend.gatewayId` não é sincronizado com `backendIds` do gateway: ao excluir um backend, o `gatewayId` de outros backends não muda, e o `POST` de backend não cria `gatewayId`. Inconsistência aceita na POC.
- `GET .../statuspipe` e `GET .../pipeline/status` têm efeito colateral (avançam o pipeline).
- Se um gateway e um backend tiverem o mesmo `gitlabId`, eles compartilham os pipelines do projeto (os testes usam isso para criar pipeline de gateway).
- O `{id}` da URL passa por `Number(...)`, então formas como `0x1`, `1e0` e `1.0` também acham o id 1.
- Campo opcional com `null` é rejeitado (`400`, "Deve ser texto"; vale também para `plugin`). A API real pode divergir; é um ponto a validar com a equipe da API.
- `backendIds: []` é aceito (o campo é obrigatório no POST como propriedade, não como lista com itens, como no swagger), e o formulário do `gateway-config` também o aceita e sempre o envia. O gateway 3 da semente tem `backendIds: []`.
- `?size=` vazio vira `400` e `?page=` vazio vira a página 0 (veja os parâmetros de `GET /v1/backends`).

O mapa do servidor, a tabela de validação, o formato de erro e as demais limitações estão em [docs/03-mock-server.md](../docs/03-mock-server.md). A cópia comentada em `docs/exemplos/server.comentado.mjs` é da primeira versão do mock (só plugins).
