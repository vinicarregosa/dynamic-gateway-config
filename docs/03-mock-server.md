# Mock server

Este documento explica a pasta `mock-server/`, que simula a API usada pela tela: provedores (`/plugins`), gateways, backends e auditoria. A **tabela completa** de rotas, parâmetros e exemplos de `curl` está no [README do mock](../mock-server/README.md); aqui ficam o mapa do servidor, o que é simulado (e por quê), a validação, o formato de erro e os limites.

| Arquivo | Conteúdo |
|---|---|
| `03-mock-server.md` | Mapa do mock, simulação, validação, dados, erros e limites |
| [`../mock-server/README.md`](../mock-server/README.md) | Todas as rotas, parâmetros e comandos, como referência rápida |
| [`exemplos/server.comentado.mjs`](exemplos/server.comentado.mjs) | Versão **antiga** do servidor, comentada linha a linha (veja a nota abaixo) |

> **Premissa do mock:** o swagger do mentor define o **formato** das respostas, mas quase nunca **como cada valor é calculado**. Tudo o que a seção [O que o mock simula](#o-que-o-mock-simula-e-uma-api-real-faria-diferente) descreve (status de pipeline, resultado de "verificar", textos do banco, contagens, auditoria) é uma regra do mock, para a tela ter o que mostrar. A API real fará diferente.

## O que o mock entrega

O mock cobre **todas as rotas no plural** da feature Gateway do swagger (27 operações), mais as rotas de provedores e o `/health`:

| Grupo | Rotas |
|---|---|
| Provedores | `GET /plugins`, `GET /plugins/{id}/attributes` |
| Gateways, cadastro | `GET /v1/gateways`, `GET /v1/gateways/{id}`, `POST /v1/gateways`, `PUT /v1/gateways/{id}`, `DELETE /v1/gateways/{id}`, `PATCH /v1/gateways/{id}/ativar`, `PATCH /v1/gateways/{id}/desativar` |
| Gateways, indicadores | `GET /v1/gateways/{id}/versao`, `/status`, `/pipelines`, `/pipeline/status?pipelineId=` e `/endpoints/contagem` |
| Backends, cadastro | `GET /v1/backends` (paginado, com filtros), `GET /v1/backends/{id}`, `POST /v1/backends`, `PUT /v1/backends/{id}`, `DELETE /v1/backends/{id}` |
| Backends, ações | `POST /v1/backends/{id}/verificar` e `POST /v1/backends/{id}/runpipe?ref=` |
| Backends, indicadores | `GET /v1/backends/{id}/status`, `/statuspipe`, `/versao`, `/versao/validar`, `/db/status` e `/apis/contagem` |
| Auditoria | `GET /v1/auditoria/gateways/{id}` e `GET /v1/auditoria/backends/{id}` |
| Outros | `GET /health`, `OPTIONS` em qualquer caminho |

Os nomes e as restrições dos campos seguem o swagger do mentor. As rotas `/plugins` seguem o briefing do projeto. **Ficam de fora**, de propósito, as rotas do swagger no **singular** (`/v1/backend...` e `/v1/auditoria/backend/{id}`): são duplicatas das rotas no plural. O swagger também não tem `runpipe` de gateway, então os pipelines de gateway só podem ser lidos.

Pontos que costumam surpreender:

- `POST /v1/gateways` e `POST /v1/backends` respondem **`200`**, como o swagger (que não usa `201`).
- `DELETE` de gateway e de backend responde `200` **sem corpo**.
- `GET /v1/backends` devolve uma página (`content`, `totalElements`, `totalPages`, `size`, `number`, `numberOfElements`, `first`, `last`, `empty`). Os campos `sort` e `pageable` do swagger não são devolvidos.
- O `PUT` (de gateway e de backend) faz um **merge raso**: cada campo enviado substitui o campo inteiro, inclusive o bloco `configuracao` do gateway.
- O campo `backends` da resposta de um gateway não é guardado: é montado a cada leitura a partir de `backendIds`, com `id`, `descricao`, `status` e `baseUrl` de cada backend. Um `backendId` que não existe em `backends` é **ignorado** nessa montagem (o id continua em `backendIds`), em vez de gerar `500`. A escrita já recusa esse caso com `400`, então ele só aparece com dado antigo ou editado à mão.
- `GET /v1/backends/{id}/versao` responde **texto puro** (`text/plain`), não JSON.
- **Um `GET` pode mudar dados:** consultar o status de um pipeline o faz avançar um passo (ver [Simulação de pipeline](#simulação-de-pipeline)).
- **Excluir um backend** tira o id dele de `backendIds` dos gateways que o vinculavam.
- O mock **não aplica valor padrão a `ativo`**: um `POST` sem `ativo` guarda o gateway sem o campo, e a lista da tela o mostra como "Inativo".

## Como executar

```bash
cd mock-server
node server.mjs                # http://localhost:3001
PORT=4000 node server.mjs      # outra porta
node --test                    # 288 testes (ver a seção Testes)
```

Não há `npm install`: o mock usa só módulos nativos do Node. Se a porta mudar, o `gateway-config/public/config.json` precisa apontar para a nova.

Os testes estão descritos em [Testes](#testes), mais abaixo.

### A versão comentada

`exemplos/server.comentado.mjs` é uma cópia **da primeira versão** do mock, quando ele servia só `/plugins` e `/plugins/{id}/attributes`. Ela não tem as rotas de gateways e de backends nem a validação. Continua útil para entender, linha a linha, como um servidor `node:http` funciona. Roda na porta 3101, para não disputar a 3001, e lê os mesmos arquivos de `mock-server/data/`.

```bash
node docs/exemplos/server.comentado.mjs
curl -i http://localhost:3101/plugins
curl -i http://localhost:3101/plugins/nao-existe/attributes
```

A primeira chamada retorna `200`, e a segunda, `404`. O servidor é encerrado com `Ctrl+C`.

## Anatomia de uma conversa HTTP

Todo o trabalho do servidor é ler um pedido em texto e devolver uma resposta em texto. Com `curl -i`, é possível ver os dois lados:

```http
GET /plugins HTTP/1.1
Host: localhost:3001
```

```http
HTTP/1.1 200 OK
Access-Control-Allow-Origin: *
Content-Type: application/json

[{"id":"kong","name":"Kong"},{"id":"3scale","name":"3scale"}]
```

| Parte | Exemplo | No código |
|---|---|---|
| Método | `GET` | `req.method` |
| Caminho | `/plugins` | `req.url` |
| Cabeçalhos do pedido | `Content-Type` | `req.headers` |
| Corpo do pedido | O JSON de um `POST` | lido por `readBody(req)` |
| Status | `200` | 1º argumento de `writeHead` |
| Cabeçalhos da resposta | `Content-Type` | 2º argumento de `writeHead` |
| Corpo da resposta | O JSON | `res.end(...)` |

| Faixa de status | Significado | Usados pelo mock |
|---|---|---|
| `2xx` | Sucesso | `200`, `204` |
| `4xx` | Erro do pedido | `400`, `404` |
| `5xx` | Erro do servidor | `500` |

**`404` ou `500`?** Um provedor listado em `plugins.json` cujo arquivo de atributos não existe é uma falha interna, então a resposta é `500`: a rota e o plugin existem, mas faltam dados. Um `id` fora da lista é erro do pedido, então a resposta é `404`.

## Formato dos erros

Todo erro tem o mesmo formato:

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

| Campo | Quando aparece |
|---|---|
| `status`, `message`, `timestamp` | Em todo erro |
| `errors` | Só em erro de validação de gateway ou de backend (`400`): lista de `{ campo, mensagem }` |

O `timestamp` tem **20 caracteres** (sem milissegundos), como todo timestamp do mock (ver [Timestamps de 20 caracteres](#timestamps-de-20-caracteres)).

> **Premissa do mock:** o swagger não define o corpo de erro. O mock adota o formato com `errors[]`, e os formulários o usam para mostrar o erro de cada campo.

| Situação | Status | `message` |
|---|---|---|
| Gateway, backend ou plugin inexistente | `404` | `Gateway não encontrado`, `Backend não encontrado` ou `Plugin não encontrado` |
| Pipeline inexistente (backend sem pipeline em `statuspipe`; `pipelineId` de outro projeto ou que não existe em `pipeline/status`) | `404` | `Pipeline não encontrado` |
| Auditoria de entidade que não existe **e** nunca teve registro | `404` | `Gateway não encontrado` ou `Backend não encontrado` |
| Rota ou método desconhecido | `404` | `Rota não encontrada` |
| Corpo de `POST`/`PUT` com campo inválido | `400` | `Dados inválidos`, mais `errors` |
| `backendId` que não existe | `400` | `Dados inválidos`, com `campo: "backendIds"` |
| JSON quebrado no corpo | `400` | `JSON inválido` |
| `page` negativo ou `size` menor que 1 | `400` | `page deve ser inteiro >= 0 e size inteiro >= 1` |
| `size=` vazio | `400` | A mesma mensagem: `Number('')` vale 0, e `size` precisa ser >= 1 |
| `pipelineId` que não é inteiro | `400` | `pipelineId deve ser um número inteiro` |
| `ref=` vazio em `runpipe` | `400` | `ref não pode ser vazio` |
| `POST`/`PUT` de gateway ou de backend com corpo que não é objeto JSON | `400` | `Dados inválidos`, com `errors: [{ campo: "corpo", mensagem: "Envie um objeto JSON" }]` |
| Falha inesperada do servidor | `500` | `Erro interno do mock` |

O swagger só documenta o `200`: todo `400` e `404` do mock segue o formato acima e é suposição.

## Validação de POST e PUT de gateway

A regra mora em `mock-server/validacao.mjs`: a função `validarGateway` é pura (recebe tudo por parâmetro, não lê arquivo e não mexe na memória do servidor), o que permite testá-la sozinha em `validacao.test.mjs`. O `server.mjs` lê os plugins e os atributos, chama a função e transforma a lista de erros em resposta `400`.

**Campos comuns** (conforme o swagger):

| Campo | Regra |
|---|---|
| `nome`, `contextPath`, `backendIds` | Obrigatórios no `POST`. No `PUT`, todos são opcionais |
| `nome` | Até 100 caracteres |
| `contextPath`, `host` | Até 150 caracteres |
| `descricao`, `urlMetricas`, `urlExterna`, `urlInterna` | Até 255 caracteres |
| `porta` | Texto com exatamente 4 caracteres |
| `enderecoIp` | IPv4, pelo regex do swagger |
| `tentativasRetentativa` | Inteiro de 0 a 10 |
| `rateLimit` | Inteiro de 1 a 10000 |
| `tags` | Lista de textos, cada um com até 100 caracteres |
| `ativo` | Verdadeiro ou falso |
| `gitlabId` | Inteiro |

Campos fora do swagger (como `id` e `backends`) são ignorados. No `PUT`, os campos enviados seguem as mesmas regras.

**`plugin` e `configuracao`.** Não existem no swagger: são campos aditivos e opcionais, uma **premissa do mock**.

| Situação | Resultado |
|---|---|
| `plugin` ausente | Aceito: o gateway fica sem provedor |
| `plugin` que não está em `plugins.json` | Erro |
| `configuracao` sem `plugin` | Erro: "Informe o plugin para enviar a configuração" |
| Chave de `configuracao` que não está em `attributes` | Erro: "Atributo não declarado para este plugin" |
| Atributo ausente em `configuracao` | Recebe o `default` (o contrato não tem `required`) |
| Atributo `type: "url"` | Aceita texto vazio ou uma URL `http`/`https` válida |
| Atributo `type: "select"` | Exige um dos `values` |
| Atributo de **tipo desconhecido** | Aceita qualquer texto |
| `POST` com `plugin` e sem `configuracao` | Todos os atributos recebem o `default` |
| `PUT` com `plugin` diferente do guardado | Erro: "Não é possível trocar o plugin de um gateway existente" |
| `PUT` com `plugin` em um gateway que não tinha | Erro `400`, com outra mensagem: "Este gateway não tem provedor; atribuir um provedor depois do cadastro não é suportado" |
| `plugin` ou campo opcional com `null` | Erro: "Deve ser texto" (o mock rejeita `null`; a API real pode divergir) |
| `PUT` sem `plugin` | Vale o `plugin` guardado |
| `PUT` com `configuracao` | Substitui o bloco inteiro |
| `PUT` sem `configuracao` | O bloco não muda |

Depois da validação de campos, o `server.mjs` confere se cada `backendId` existe em `backends`.

`backendIds: []` é **aceito** pelo mock: a lista é válida, só não tem itens. Isso segue o swagger, em que `backendIds` é obrigatório no `POST` como propriedade (precisa estar no corpo), sem exigir itens. O formulário do `gateway-config` também aceita a lista vazia e sempre a envia. O gateway 3 da semente tem `backendIds: []`.

`?page=` vazio **não** gera erro: vale a página 0, pelo mesmo motivo.

## Validação de POST e PUT de backend

A regra mora em `mock-server/validacao-backend.mjs`: `validarBackend` também é uma função **pura**, no mesmo estilo de `validarGateway`, testada sozinha em `validacao-backend.test.mjs`. Os campos vêm do `BackendCreateDTO` e do `BackendUpdateDTO` do swagger (18 campos); `id` e `gatewayId` do corpo são **ignorados**.

| Regra | Detalhe |
|---|---|
| Obrigatórios no `POST` | `nome`, `descricao`, `versao`, `gitlabId`, `status`, `ambiente`, `responsavel`, `baseUrl`, `urlRepo`, `urlDocumentacao`, `urlLogs`, `urlHealthCheck`, `apiNumero`, `stack`, `techTags`. Basta o campo **existir**: `""` vale, porque o swagger tem `minLength 0`. Erro: `Campo obrigatório` |
| No `PUT` | Nenhum é obrigatório, mas os enviados seguem as mesmas regras |
| Tamanho máximo | `nome` até 100; `descricao`, `baseUrl`, `urlRepo`, `urlDocumentacao`, `urlLogs` e `urlHealthCheck` até 255; `versao` e `responsavel` até 20; `dataUltimaVerificacao` até 20 **só no `PUT`** (no `BackendCreateDTO` não há limite) |
| Valores aceitos | `status` e `ultimoStatus`: `UP`, `DOWN`, `DEGRADED` ou `UNKNOWN`; `ambiente`: `DEV`, `HML` ou `PRD` |
| Tipos | `gitlabId`: inteiro; `stack` e `techTags`: lista de textos; `apiNumero`, `detalhesErro` e `dataUltimaVerificacao`: texto |
| Formato das URLs | **Não** é conferido (o swagger só tem `maxLength`) |
| `null` em campo opcional | Rejeitado, como no gateway |
| Corpo que não é objeto | `400` com `errors: [{ campo: "corpo", mensagem: "Envie um objeto JSON" }]` |

O `POST` completa o que faltar: `ultimoStatus` vale `UNKNOWN`, `detalhesErro` vale `""` e `dataUltimaVerificacao` vale a hora da criação; o que o cliente enviar vence esses padrões. O `gitlabId` merece atenção: sem ele o `POST` responde `400` com `campo: "gitlabId"`, e é isso que a tela de cadastro de backend mostra quando a pessoa deixa o campo vazio ([09-detalhes-e-backends.md](09-detalhes-e-backends.md#o-que-é-enviado-e-o-gitlabid)).

## O que o mock simula (e uma API real faria diferente)

O swagger descreve **o formato** de cada resposta. O **valor** (qual status, qual contagem) o swagger não diz, então o mock inventa uma regra simples e determinística. As regras ficam em `mock-server/simulacao.mjs`, em funções puras.

**O que é fato do swagger:**

- `/v1/backends/{id}/versao` responde `string` pura (por isso `text/plain`, e `responseType: 'text'` no Angular).
- `GatewayHealthStatusDTO` tem `totalUp`, `totalDown` e `totalUnknown`, **sem** contador de `DEGRADED`.
- `dataUltimaVerificacao` do `BackendUpdateDTO` tem `maxLength 20`.
- `GitLabPipelineDTO.status` é texto livre.
- Não existe `runpipe` de gateway.

**O que é premissa do mock:**

| Rota | Regra do mock |
|---|---|
| `gateways/{id}/versao` | `versaoGitlab` vem de `data/versoes-gitlab.json`, pelo `gitlabId` do gateway; sem entrada, `0.0.0` |
| `gateways/{id}/status` | Usa o `ultimoStatus` de cada backend vinculado (sem o campo, `UNKNOWN`). `statusAgregado`: sem backends ou todos `UNKNOWN` dá `UNKNOWN`; todos `UP` dá `UP`; todos `DOWN` dá `DOWN`; qualquer outro caso (inclusive só `DEGRADED`) dá `DEGRADED`. O campo `ativo` aparece, mas **não** altera o agregado. Como `DEGRADED` não tem contador, `totalUp + totalDown + totalUnknown` pode ser menor que `totalBackends` |
| `gateways/{id}/pipelines` | Os pipelines cujo `projectId` é o `gitlabId` do gateway, do `id` maior para o menor. Não altera nada |
| `gateways/{id}/endpoints/contagem` | `totalBackends` é o número de `backendIds` que existem; `fonte` é `backends vinculados (simulado)` |
| `backends/{id}/status` | Só leitura: o `ultimoStatus` (sem o campo, `UNKNOWN`) |
| `backends/{id}/versao` | A versão do GitLab (`versoes-gitlab.json`); sem entrada, a `versao` da entidade. O swagger não diz qual das duas |
| `backends/{id}/versao/validar` | `versaoEntidade` é a `versao` do backend, `versaoGitlab` é a mesma da rota `/versao`, e `versoesConcordam` compara as duas |
| `backends/{id}/db/status` | `urlConsultada` é `baseUrl + "/health/db"`; `status` copia o `status` do backend; `detalhes` é um texto fixo por status; `dataConsulta` é a hora atual |
| `backends/{id}/apis/contagem` | `urlConsultada` é `baseUrl + "/v3/api-docs"`; `totalEndpoints = 2 + 3 * id`; `totalOperacoes = 2 * totalEndpoints`; `fonte` é `OpenAPI (simulado)` |

O backend 3 da semente mostra versões que discordam de propósito: `3.0.0` na entidade e `3.0.1` no GitLab.

### Simulação de pipeline

Um **pipeline** é uma execução automatizada de build e deploy no GitLab. O mock guarda os pipelines em memória (`data/pipelines.json` na subida) e os faz **andar** a cada consulta de status:

```text
POST /runpipe        cria o pipeline:                       created
GET  /statuspipe     responde "created"  e avança para:     running
GET  /statuspipe     responde "running"  e avança para:     success   (ou failed)
GET  /statuspipe     responde "success"  e fica assim (final)
```

- **Cada consulta responde o estado de agora e só depois avança.** Por isso `runpipe` seguido de três `statuspipe` mostra `created`, `running` e `success` (conferido com `curl` contra o mock; o quarto `statuspipe` continua em `success`). A regra vale para `GET /v1/backends/{id}/statuspipe` e para `GET /v1/gateways/{id}/pipeline/status`.
- **O último passo é `failed`** se o backend do projeto tem `status: "DOWN"` (conferido no momento do passo). Nos pipelines de **gateway** o último passo é sempre `success`.
- `success` e `failed` são **finais**: nada muda, nem o `updatedAt`.
- **Um `GET` com efeito colateral** é o que uma API real **não** faria: aqui serve para a tela mostrar um pipeline andando sem ter um GitLab de verdade.
- `statuspipe`, do backend, olha sempre o pipeline **mais recente** do projeto (o de maior `id`). `pipeline/status`, do gateway, aceita `pipelineId` opcional (sem ele, vale o mais recente); um `pipelineId` de outro projeto, ou que não existe, responde `404`.
- Os valores de `status` (`created`, `running`, `success`, `failed`) são hipótese: o swagger tem texto livre.

Campos de um pipeline criado por `runpipe`: `id` sequencial em todos os projetos; `iid` sequencial dentro do projeto; `projectId` é o `gitlabId` do backend; `source` é `api`; `ref` é o recebido (`main` se ausente; `ref=` vazio dá `400`); `sha` é o `id` em hexadecimal, com zeros à esquerda até 40 caracteres; `name` é `Deploy <nome do backend>`; `webUrl` é `https://gitlab.exemplo.local/projeto/<projectId>/-/pipelines/<id>`; `createdAt` e `updatedAt` têm 20 caracteres.

### Verificar

`POST /v1/backends/{id}/verificar` **grava** no backend (por isso é `POST`, e não `GET`). O resultado é o próprio `status` do backend, com uma exceção: só quando o `status` é `UNKNOWN` o mock olha a `urlHealthCheck`, e o resultado vira `UP` se ela começa com `http://` ou `https://`, ou `DOWN` no resto. O mock grava:

| Campo do backend | Valor gravado |
|---|---|
| `status` e `ultimoStatus` | O resultado |
| `dataUltimaVerificacao` | A hora atual (20 caracteres) |
| `detalhesErro` | `DOWN`: "Falha simulada: servidor fora do ar"; `DEGRADED`: "Resposta lenta simulada"; os outros: `""` |

A resposta é um `BackendHealthStatusDTO` (`id`, `nome`, `urlHealthCheck`, `ultimoStatus`, `dataUltimaVerificacao`, `detalhesErro`). `GET .../status` devolve o mesmo formato **sem** gravar nada. Um backend `UP` ou `DOWN` da semente, portanto, continua com o mesmo status depois de verificado: mudam a data e, no `DOWN`, o texto de `detalhesErro`.

### Texto puro em `/versao`

A resposta de `GET /v1/backends/{id}/versao` é só `3.0.1`, com `Content-Type: text/plain; charset=utf-8`, sem aspas nem chaves. O motivo é o swagger (`string`, não objeto). Quem consome precisa ler como texto: no Angular, `http.get(url, { responseType: 'text' })`; sem isso, o `HttpClient` tenta interpretar a resposta como JSON e falha.

### Timestamps de 20 caracteres

Todo timestamp gerado pelo mock tem 20 caracteres, como `2026-12-03T10:00:00Z` (sem milissegundos). O motivo é o `maxLength 20` de `dataUltimaVerificacao` no `BackendUpdateDTO`: `new Date().toISOString()` sozinho gera 24 caracteres (`2026-12-03T10:00:00.123Z`) e seria recusado se a tela o devolvesse num `PUT`. A função `agora()` (em `simulacao.mjs`) corta os milissegundos. Vale também para o `timestamp` dos erros e do `/health`. Um valor que o cliente envia no `POST` (que não tem limite no `BackendCreateDTO`) é guardado como veio.

## Auditoria

O swagger só diz que a auditoria é uma **lista de objetos livres**. O formato abaixo é uma **premissa do mock** (`auditoria.mjs`). A lista fica em memória, começa vazia e zera ao reiniciar. Cada item:

```json
{ "id": 7, "entidade": "BACKEND", "entidadeId": 2, "acao": "EXECUTAR_PIPELINE",
  "usuario": "ator fixo do mock", "dataHora": "2026-12-03T19:43:57Z", "detalhes": "Pipeline 6 na ref dev" }
```

| Ponto | Regra |
|---|---|
| Ator | `usuario` é sempre o ator fixo do mock: o mock não tem login (Keycloak está fora do escopo, ADR-GW-07) |
| Ações de gateway | `CRIAR`, `ATUALIZAR`, `EXCLUIR`, `ATIVAR`, `DESATIVAR` |
| Ações de backend | `CRIAR`, `ATUALIZAR`, `EXCLUIR`, `VERIFICAR`, `EXECUTAR_PIPELINE` |
| O que registra | Toda mutação que o servidor **aceita** (resposta `200`). Pedido recusado (`400` ou `404`) não registra |
| `detalhes` | Texto livre. No `ATUALIZAR`, lista os campos enviados, na ordem do swagger (`Campos: nome, rateLimit`; sem nenhum campo conhecido, `Campos: nenhum`) |
| Ordem | Do mais recente para o mais antigo, pela ordem de registro (não pela data): duas ações no mesmo segundo ficam na ordem certa |
| `404` | Só quando a entidade não existe **e** nunca teve registro. Uma entidade excluída continua devolvendo `200` com o histórico; uma que existe e nunca mudou devolve `200` com `[]` |

Ao excluir um backend, cada gateway que o vinculava perde o id em `backendIds` e ganha um `ATUALIZAR` ("Backend 2 removido de backendIds (backend excluído)"). Isso é decisão do mock; o swagger não diz nada. A tela mostra o histórico sob demanda ([09-detalhes-e-backends.md](09-detalhes-e-backends.md#auditoria-sob-demanda)).

## Dados semente

Os arquivos em `mock-server/data/` fazem o papel do banco de dados da API. O Angular nunca os lê: ele só recebe o conteúdo pelos endpoints.

| Arquivo | Conteúdo | Quem o usa |
|---|---|---|
| `plugins.json` | `kong` e `3scale` | `GET /plugins` |
| `attributes/kong.json` | `endpoint` (`url`) e `environment` (`select`: `development`, `production`) | `GET /plugins/kong/attributes` e validação |
| `attributes/3scale.json` | `adminPortal` (`url`) e `deployment` (`select`: `hosted`, `self-managed`) | `GET /plugins/3scale/attributes` e validação |
| `gateways.json` | 3 gateways, descritos abaixo | `/v1/gateways` |
| `backends.json` | 3 backends | `/v1/backends` |
| `pipelines.json` | 5 pipelines, descritos abaixo | `pipelines`, `pipeline/status`, `statuspipe` |
| `versoes-gitlab.json` | A versão de cada projeto do GitLab, pelo `gitlabId` (projetos 101, 201, 202 e 203). **Estático:** nenhuma rota o altera | `versao` de gateway e de backend |

| Gateway | Provedor | Situação | Backends | Projeto do GitLab |
|---|---|---|---|---|
| 1, Gateway Pagamentos | `kong` | Ativo | 1 e 2 | 101 |
| 2, Gateway Cadastro | `3scale` | Ativo | 3 | 102 |
| 3, Gateway Relatorios | nenhum | Inativo | nenhum | 103 |

| Backend | Status | Projeto do GitLab | Pipelines |
|---|---|---|---|
| 1, Backend Pagamentos | `UP` | 201 | id 4 `success` |
| 2, Backend Cadastro | `UP` | 202 | nenhum |
| 3, Backend Clientes | `DOWN` | 203 | id 5 `failed` |

Os pipelines dos gateways são: o gateway 1 tem dois (id 1 `success` e id 2 `running`), o gateway 2 tem um (id 3 `success`) e o gateway 3 não tem nenhum. Os gateways 2 e 3 (projetos 102 e 103) ficam sem versão em `versoes-gitlab.json`.

O gateway 3 existe de propósito: é o caso de um gateway **sem provedor** (e sem backends, e sem pipelines). O backend 2 não tem pipeline, para a tela mostrar o caso "ainda não tem pipeline". O backend 3 está `DOWN`, tem a versão da entidade diferente da do GitLab e um pipeline que falhou. Para incluir um provedor novo, basta adicioná-lo a `plugins.json` e criar `data/attributes/{id}.json`; nenhum código muda.

Cada objeto em `attributes` descreve um campo da tela:

| Propriedade | Significado |
|---|---|
| `name` | Identifica o campo |
| `type` | Define o tipo de campo: `url` ou `select` |
| `values` | Lista as opções de um `select`; fica vazia em `url` |
| `default` | Define o valor inicial |

Os campos do 3scale são ilustrativos e ainda precisam ser conferidos na documentação oficial.

**Persistência.** Gateways, backends, pipelines e a auditoria ficam em memória: os três primeiros são carregados na subida, e a auditoria começa vazia. O que for criado, alterado ou excluído vale **só até reiniciar** o servidor, e os arquivos de `data/` nunca são reescritos. Os `id` novos são sequenciais, a partir do maior `id` existente.

## CORS

O mock responde a todo pedido com:

```text
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS
Access-Control-Allow-Headers: Authorization, Content-Type
```

O CORS não protege o servidor: quem bloqueia é o navegador. Por isso, o `curl` nunca sofre esse bloqueio.

```text
1. A página em :3000 quer chamar :3001
2. Para POST com JSON, PUT, PATCH e DELETE, o navegador pergunta antes: OPTIONS /v1/gateways   preflight
3. O mock responde 204 com os Access-Control-*                                         autorização
4. O navegador envia o pedido de verdade
5. O navegador só entrega a resposta à página se o cabeçalho permitir
```

Pedidos simples (um `GET` sem cabeçalhos especiais) podem ir direto, sem preflight. Os de escrita (`PUT`, `PATCH`, `DELETE` e `POST` com `Content-Type: application/json`) exigem o preflight, e é por isso que o mock trata `OPTIONS` antes de qualquer outra rota.

Um nome de cabeçalho escrito errado, como `Acess-Control` com um `c` a menos, não aparece no `curl`: quem lê esse cabeçalho é o navegador.

`Access-Control-Allow-Origin: *` serve ao desenvolvimento local, mas não à produção. A mesma regra vale para o `config.json` e o `main.js` entregues pelo `gateway-config`.

## Limitações

| Limitação | Efeito |
|---|---|
| Sem autenticação | O mock permite o cabeçalho `Authorization` em CORS, mas nunca o confere. Essa combinação pode dar a falsa impressão de que a autenticação funciona |
| Sem persistência | Reiniciar o servidor volta aos dados semente e zera a auditoria |
| `backend.gatewayId` defasado | Não sincroniza com `backendIds`: vincular, desvincular ou excluir backends não altera o `gatewayId` dos backends, e `POST /v1/backends` não cria `gatewayId` |
| `GET` com efeito colateral | `statuspipe` e `pipeline/status` avançam o pipeline; uma API real não faria isso |
| Valores simulados | Status, contagens, `urlConsultada` e textos do banco são regras do mock, não da API real |
| Pipelines compartilhados por `gitlabId` | Se um gateway e um backend tiverem o mesmo `gitlabId`, eles compartilham os pipelines do projeto (os testes usam isso para criar pipeline de gateway) |
| Sem concorrência nem regras de negócio | Duas requisições simultâneas não são tratadas como num backend real |
| Divergência possível com o backend real | O mock segue o swagger e as premissas de projeto, mas só a equipe da API pode confirmar o contrato final |
| `{id}` passa por `Number(...)` | Formas como `0x1`, `1e0` e `1.0` também acham o id 1 |
| `null` em campo opcional | O mock responde `400` ("Deve ser texto"); a API real pode aceitar `null` |
| Sem valor padrão para `ativo` | `POST` sem `ativo` guarda o gateway sem o campo; a lista mostra "Inativo" |
| `?size=` e `?page=` vazios | `size=` vira `400`; `page=` vira a página 0 |
| `backendIds: []` | Aceito pelo mock e pelo formulário, como no swagger (o campo é obrigatório no `POST`, mas a lista pode ser vazia) |
| Excluir um gateway não toca nos backends | Os backends continuam existindo, com o `gatewayId` antigo |

## Testes

`node --test` roda **288 testes** (confirmado na última execução) com os módulos nativos do Node (`node:test` e o `fetch` global):

| Arquivo | Testes | O que cobre |
|---|---|---|
| `validacao.test.mjs` | 26 | `validarGateway`, sem rede: campos comuns, limites do swagger, `plugin`, `configuracao`, POST e PUT, `null` rejeitado |
| `validacao-backend.test.mjs` | 64 | `validarBackend`, sem rede: um teste por campo obrigatório, por limite de tamanho e por valor aceito, tipos, POST e PUT |
| `simulacao.test.mjs` | 41 | As funções puras da simulação: status agregado em todas as combinações, verificação, avanço do pipeline (inclusive `failed`), pipeline novo, contagem |
| `auditoria.test.mjs` | 11 | O histórico em memória: formato do item, ordem do mais recente ao mais antigo, separação por entidade |
| `server.test.mjs` | 146 | O servidor inteiro, por HTTP: erros `400` e `404`, `DELETE` e `PATCH`, `POST`/`PUT`/`DELETE` de backend, as rotas de leitura e de ação, auditoria, paginação, filtros e CORS |

O `server.test.mjs` sobe o `server.mjs` como **processo filho**, numa porta livre pedida ao sistema (`listen(0)`), e o encerra no fim de cada grupo. Os testes de rotas que **alteram** dados criam as próprias entidades; os de leitura usam um servidor próprio, sem alterações. Como os dados ficam em memória e os arquivos de `data/` nunca são reescritos, os testes não alteram o repositório. Um grupo de testes usa uma **cópia temporária** de `server.mjs`, `validacao.mjs`, `validacao-backend.mjs`, `simulacao.mjs`, `auditoria.mjs` e `data/`, com o gateway 1 apontando para um backend que não existe, para provar que a leitura ignora o id em vez de responder `500`.

Verificação: as rotas e os erros descritos aqui foram conferidos por esses testes e por `curl` contra o mock. O comportamento das telas contra o mock é coberto pelos testes automatizados do `gateway-config`, que simulam a API; só o que está listado em [09-detalhes-e-backends.md](09-detalhes-e-backends.md) foi visto no navegador.

## Mapa do arquivo

```text
Importações e constantes      roda uma vez, ao iniciar
Dados em memória              gateways, backends, pipelines (versoesGitlab e auditoria ao lado)
Funções auxiliares            readJson, sendJson, sendText, sendError, readBody, backendsVinculados, withBackends,
                              findGateway, findBackend, camposEnviados, readValidGateway, readValidBackend,
                              saudeDoBackend, versaoGitlabDe, responderPipelineEAvancar, pipelinesDoProjeto
handleRequest                 roda a cada pedido e decide a resposta
createServer + listen         liga o servidor
```

As regras puras ficam em módulos próprios, que não leem arquivo nem mexem na memória do servidor:

| Módulo | Conteúdo |
|---|---|
| `validacao.mjs` | `validarGateway` |
| `validacao-backend.mjs` | `validarBackend` |
| `simulacao.mjs` | `agora`, `statusAgregado`, `resultadoVerificacao`, `detalhesErroDe`, `detalhesBancoDe`, `contagemApis`, `novoPipeline`, `avancarPipeline` |
| `auditoria.mjs` | `criarAuditoria` (histórico em memória) e o ator fixo da auditoria |

## Caminho de um pedido

Exemplo 1: `PUT /v1/gateways/1`

```text
1. createServer recebe o pedido e chama handleRequest
2. O método não é OPTIONS, então a triagem continua
3. pathname = /v1/gateways/1; a expressão regular guarda "1"
4. A rota de PUT em gateway corresponde
5. findGateway procura o gateway 1; se não existir, responde 404
6. readValidGateway lê o corpo, lê plugins e atributos e chama validarGateway
7. Se houver erros, responde 400 com errors[]; senão confere os backendIds
8. O servidor faz o merge raso { ...atual, ...corpo, id } e guarda em memória
9. A auditoria registra ATUALIZAR, com os campos enviados
10. sendJson responde 200 com o gateway, já com o campo backends montado
```

Exemplo 2: `GET /v1/backends/2/statuspipe`

```text
1. A expressão backendLeituraRoute guarda "2" e "statuspipe"
2. findBackend procura o backend 2; se não existir, responde 404
3. pipelinesDoProjeto(gitlabId) lista os pipelines do projeto, do maior id ao menor; o primeiro é o mais recente
4. Sem pipeline, responde 404 "Pipeline não encontrado"
5. responderPipelineEAvancar troca o pipeline guardado pelo próximo estado (avancarPipeline)
   e responde com o estado ANTERIOR, o de agora
```

Qualquer falha com `status` (como JSON quebrado) vira a resposta correspondente; qualquer outra vira `500`.

## Por que `async` não trava o servidor

O Node executa o JavaScript em uma única linha de execução. Se a leitura do arquivo travasse essa linha, todos os outros pedidos esperariam.

```text
1. await readFile(...)    o Node pede o arquivo ao sistema e libera a linha
2. Outros pedidos rodam
3. O arquivo fica pronto  a função continua depois do await
```

Esse mecanismo se chama **event loop**.

## Erros encontrados na primeira versão

Cada erro apareceu em um momento diferente, e essa é a parte que mais ajuda a depurar. Eles são da primeira versão do servidor (a de `exemplos/server.comentado.mjs`):

| Erro | Quando aparece | Mensagem | Lição |
|---|---|---|---|
| `}` de `handleRequest` fechada cedo demais | Ao iniciar | `SyntaxError: Illegal return statement` | `return` só existe dentro de uma função |
| `newDate()` sem espaço | Só no primeiro `404` | `ReferenceError: newDate is not defined` | Erro em caminho raro fica escondido até esse caminho rodar |
| `return` ausente depois de `sendJson` | Logo após um `200` | `ERR_HTTP_HEADERS_SENT` | Cada resposta só pode ser encerrada uma vez |
| `Acess-Control` com um `c` | Só no navegador | O servidor não mostra erro; o navegador bloqueia | O `curl` não aplica CORS, então não revela esse erro |

Testar só o caminho feliz não basta: é preciso testar também os erros.

## Glossário

- **Porta:** número que identifica um serviço na máquina, como a 3001.
- **Rota:** combinação de método e caminho que o servidor sabe atender.
- **Status HTTP:** código do resultado. `2xx` é sucesso, `4xx` é erro do pedido, `5xx` é erro do servidor.
- **Cabeçalho:** informação que acompanha o pedido ou a resposta.
- **CORS:** regra do navegador que controla o acesso entre origens diferentes.
- **Preflight:** pedido `OPTIONS` que o navegador faz antes de certas chamadas.
- **Merge raso:** combinar dois objetos substituindo cada campo inteiro, sem misturar o conteúdo interno de objetos aninhados.
- **Dados semente:** dados iniciais carregados na subida do servidor.
- **Função pura:** função que só usa os parâmetros recebidos e não altera nada fora dela; é fácil de testar sozinha.
- **Pipeline:** execução automatizada de build e deploy no GitLab.
- **Efeito colateral:** mudança de estado causada por uma operação que, em princípio, só deveria ler (aqui, um `GET` que avança um pipeline).
- **Auditoria:** histórico de quem fez o quê e quando.
- **`text/plain`:** tipo de conteúdo de uma resposta que é só texto, sem estrutura JSON.
- **`async` e `await`:** forma de esperar algo demorado sem travar o programa.
- **`req` e `res`:** o pedido recebido e a resposta em construção.
