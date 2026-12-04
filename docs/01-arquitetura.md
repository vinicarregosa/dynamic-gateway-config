# Arquitetura: mapa do sistema e contrato

Este documento descreve como as peças do projeto se conectam e o que o projeto trata como fato ou como hipótese.

## Objetivo

O projeto entrega o componente **Gateway** do API Center: o cadastro de gateways e uma tela de configuração orientada a metadados. A API informa quais campos existem para cada provedor (Kong, 3scale...), e a interface os desenha sem ter uma implementação específica para cada um. Além disso, o componente cobre **toda a feature Gateway do swagger do mentor**: gateways, backends (cadastro, indicadores e ações como verificar e executar pipeline) e auditoria. O resultado serve de referência para equipes que precisem construir telas semelhantes dentro de um portal de micro-frontends.

O que o projeto **não** faz está em [Fora do escopo](#fora-do-escopo) e, de forma resumida, no [README da raiz](../README.md).

## Micro-frontends

Um micro-frontend divide uma tela grande em aplicações menores, publicadas separadamente. A **Shell** é a aplicação principal: faz o login, monta o menu e carrega as outras aplicações sem conhecer o código delas.

O que define um micro-frontend é a independência de build e publicação, não o local da pasta:

- Cada aplicação tem o próprio `package.json` e o próprio build.
- Cada uma roda no próprio container e na própria porta.
- A Shell não importa código do micro-frontend: conhece só o endereço e a tag HTML.
- Uma aplicação pode ser alterada e publicada sem recompilar a outra.

| Ganho | Custo |
|---|---|
| Cada equipe publica de forma independente | Cada `main.js` carrega a própria cópia do Angular |
| A Shell não depende do framework de cada equipe | É preciso configurar CORS e endereços |
| Uma falha fica mais isolada | A comunicação depende de contratos, como eventos e atributos |

Para poucas telas de uma única equipe, um único projeto Angular seria mais simples. Micro-frontends compensam quando várias equipes precisam evoluir e publicar sem depender umas das outras.

## Código e dados

- **Código:** o `ng build` gera arquivos prontos, como `main.js`. Um servidor web, como o Nginx, apenas os entrega ao navegador.
- **Dados:** o código roda no navegador e chama a API, que aplica as regras de negócio. Em um ambiente real, esse papel é de uma aplicação como o Spring. Neste repositório, é do mock server.

## Caminho de uma requisição em uma Shell de referência

O exemplo abaixo descreve uma Shell já existente, com login por Keycloak e dois micro-frontends, que serviu de referência para este projeto.

```text
1. Navegador -> shell :3000           index.html e JS da Shell     CÓDIGO
2. Navegador -> keycloak :8080        login e retorno com token    AUTENTICAÇÃO
3. Navegador -> shell :3000           /microfrontends.json         CONFIGURAÇÃO
4. Shell cria os botões e as tags <project-list> e <member-manager> no HTML
5. Navegador -> project-list :4200    main.js do 1º item da lista  CÓDIGO
6. Clique -> member-manager :4201     main.js                      CÓDIGO
7. main.js registra <member-manager> e o Angular desenha a tela
8. Navegador -> mock-members :3002    /members?projectId=...       DADOS
```

O passo 4 cria tags que o navegador ainda não conhece, então elas ficam vazias. No passo 7, `customElements.define` ensina ao navegador o que aquela tag significa, e o elemento que já estava na página ganha vida. Esse processo se chama **upgrade**.

## Conceitos do caminho

- **Web Component:** tag HTML personalizada. Qualquer página pode usá-la, sem saber que foi feita em Angular.
- **CORS:** regra do navegador que controla o acesso entre origens diferentes.
- **Origem:** combinação de protocolo, domínio e porta. `:3000` e `:4201` são origens distintas.
- **Origem de execução:** um `main.js` servido pela porta 4201 roda na página da 3000, então suas chamadas partem da origem 3000.
- **Rede Docker:** liga os containers entre si. O navegador fica fora dela, por isso o código chama `localhost`, e não o nome do container.
- **Comunicação entre micro-frontends:** eles não se importam diretamente. Um dispara um evento, e a Shell repassa o dado por atributo.

## Ambiente de desenvolvimento e produção

| Camada | Desenvolvimento | Produção (esperado) |
|---|---|---|
| Entrega do frontend | Nginx em Docker | Nginx em containers |
| API | Mock server | Principalmente Spring |
| Execução dos containers | Docker Compose | Kubernetes |

- **Cluster:** conjunto de máquinas operado como uma só plataforma.
- **Kubernetes:** distribui os containers nessas máquinas e os reinicia quando falham.
- **API Gateway:** porta de entrada para as APIs, com regras como autenticação e limite de requisições. Kong e 3scale são exemplos.

## Estrutura do repositório

```text
dynamic-gateway-config/
├── docs/                  documentação
├── gateway-config/        micro-frontend Angular
├── mock-server/           API simulada
└── portal/                Shell mínima
```

"Shell" é o nome do conceito, e **Portal** é o nome dado a ela neste projeto. A lista de micro-frontends fica em `portal/public/microfrontends.json`, porque quem a entrega é o próprio Portal.

**Decisão:** `portal/` e `gateway-config/` ficam como pastas irmãs no mesmo repositório, para que um único clone rode tudo. Em um projeto real, cada equipe é dona do próprio micro-frontend, e repositórios separados são o mais comum nesse cenário.

## Caminho de uma requisição

```text
1. Navegador -> portal :3000          index.html e JS do Portal     CÓDIGO
2. Navegador -> portal :3000          /microfrontends.json          CONFIGURAÇÃO
3. Portal cria o botão e a tag <gateway-config>
4. Navegador -> gateway-config :4202  main.js e os chunk-*.js iniciais CÓDIGO
5. Navegador -> gateway-config :4202  config.json (ao lado do main.js)  CONFIGURAÇÃO
6. main.js registra <gateway-config>, e o Angular desenha a tela
   (o Portal espera esse registro por até 5 s; se não vier, mostra um erro)
7. Navegador -> API :3001 (mock)      GET /v1/gateways              DADOS
8. Clique em "Novo gateway" ou em "Editar" (o hash muda)
   Navegador -> gateway-config :4202  chunk-*.js do formulário (@defer)  CÓDIGO
9. Navegador -> mock :3001            GET /plugins                  DADOS
   (e GET /v1/backends?page=0&size=100, e GET /v1/gateways/{id} na edição)
10. Escolha de um provedor, por exemplo Kong
11. Navegador -> mock :3001           GET /plugins/kong/attributes  DADOS
12. A tela desenha os campos a partir dos metadados
13. Salvar: POST (ou PUT) /v1/gateways com os campos comuns, plugin e configuracao
```

Os detalhes seguem outro caminho: o clique em "Detalhes" muda o hash para `#/gateways/{id}` (ou `#/backends/{id}`), o navegador baixa o chunk da tela (`@defer`) e a tela dispara **vários pedidos independentes**, um por indicador (versão, status, contagem, pipelines...). O histórico de auditoria só é baixado e pedido depois do clique em "Ver histórico" ([Telas e onde cada informação aparece](#telas-e-onde-cada-informação-aparece)).

Nos passos 7 a 13, a origem da chamada é `:3000`, mesmo com o código tendo vindo da `:4202`. Por isso, a API precisa autorizar essa origem por CORS. O mesmo vale para o `config.json` do passo 5: ele é pedido pelo código do `main.js` e entregue pela origem `:4202` a uma página da `:3000`. Se o passo 5 falhar, o passo 6 não acontece: o `main.js` não registra a tag, e o Portal avisa com uma mensagem de erro depois de 5 s (detalhes em [07-portal.md](07-portal.md)).

A ordem dos passos 7 e 9 depende da tela aberta: a lista de gateways é a primeira a ser pedida, e `GET /plugins` só é chamado quando o formulário é aberto. Abrir o módulo com um deep link (por exemplo `#/gateways/2/editar`) pula o passo 7 e vai direto ao formulário.

## Decisões de projeto

| Decisão | Alternativa descartada | Motivo |
|---|---|---|
| Web Component | iframe | Mantém a tela integrada à página |
| Web Component | Module Federation | Mais independência entre equipes, ao custo de um `main.js` maior |
| Shadow DOM | `Emulated` | Testado: o encapsulamento emulado não barrou o CSS do Portal |
| Metadados vindos da API | Tela específica por gateway | Um gateway novo muda dados, não código |
| Portal em TypeScript puro | Angular ou React | Pequeno e sem acoplamento |
| Mock próprio com `node:http` | Express ou json-server | Sem dependências, e o CORS fica visível |
| Monorepo | Repositórios separados | Um clone roda tudo |
| Dois níveis: provedor e gateway cadastrado | Um só formulário misturando tipo e instância | Evita dois formulários para o mesmo objeto (ADR-GW-03) |
| Navegação pelo hash da URL, sem roteador | `@angular/router` | A Shell é dona do caminho e do `<base href>` da página; o hash não precisa de fallback no servidor |
| Cada indicador com a própria `Carga` (estado e valor próprios) | Um único estado de carregamento por tela | Um indicador que falha não derruba os outros |
| Auditoria carregada só depois do clique (`@defer (on interaction)`) | Buscar o histórico ao abrir o detalhe | Quem não pede o histórico não paga o arquivo nem o pedido |
| Detalhes e formulários em `@defer` | Tudo no `main.js` | O código inicial fica pequeno; cada tela baixa o seu chunk quando é aberta |
| Seguir o swagger (rotas no plural; `backendIds: []` aceito) | Inventar rotas ou regras mais rígidas | O mock e a tela falam o contrato do mentor; as rotas no singular, duplicadas, ficam de fora |
| Endereço da API em `config.json` | Valor fixo no código ou em `environment` | O mesmo build serve a ambientes diferentes, sem recompilar |

Toda decisão acima tem custo. Registrar o que foi perdido é tão importante quanto registrar o que foi ganho.

## Por que começar do zero

Um formulário com campos fixos, como o de um CRUD comum, não foi reaproveitado. Copiá-lo reproduziria um padrão que o projeto pretende evitar: uma tela por gateway, com os campos escritos no código.

## Fatos e hipóteses

### Fato: o Swagger do Tag

A API de tags usada como referência documenta tags, backends e integrações, mas não tem a configuração dinâmica. O arquivo Swagger é de uso interno e não faz parte deste repositório.

```json
{
  "id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "name": "Produção",
  "description": "Tag para ambientes de produção",
  "type": "Ambiente"
}
```

- Uma tag é uma classificação aplicada a um backend, ligada por `tagIds`.
- `GET /v1/tags` responde paginado, com os itens em `content`.
- A autenticação é por JWT do Keycloak, no cabeçalho `Authorization: Bearer ...`.

Termos úteis para ler um Swagger:

| Termo | Significado |
|---|---|
| `$ref` | Aponta para um modelo definido em outra parte do arquivo |
| `required` | Lista os campos obrigatórios |
| `readOnly` | O servidor gera o valor, e ele não é enviado na criação |
| `minLength: 1` | Impede texto vazio |

### Fato: o swagger do Gateway

O swagger do mentor (`swagger_gateway.json`, de uso interno e fora deste repositório) define a feature Gateway: `/v1/gateways`, `/v1/backends` e `/v1/auditoria`, com nomes dos campos, restrições (como `maxLength`, a `porta` de 4 caracteres e os limites de `rateLimit`) e os status de resposta. São **27 operações no plural**, mais 14 no singular (`/v1/backend...`) que duplicam as do plural e **ficaram de fora de propósito**. É a fonte de todos os campos de gateway e de backend usados pelo projeto, **exceto** os pontos da próxima seção. Detalhes do swagger que o projeto segue: `POST` responde `200` (e não `201`), nenhum campo da resposta é marcado como obrigatório, `/v1/backends/{id}/versao` responde texto puro, e a auditoria é uma lista de objetos livres.

A lista de rotas do contrato está no [README da raiz](../README.md#contrato-da-api).

### Hipótese: o contrato da configuração dinâmica

| Operação | Endpoint | Status |
|---|---|---|
| Listar provedores | `GET /plugins` | Implementada |
| Buscar metadados | `GET /plugins/{pluginId}/attributes` | Implementada |
| Salvar valores | `PUT /plugins/{pluginId}/configuration` | Não implementada; no lugar, a configuração segue dentro do cadastro (`configuracao`) |

```json
{ "name": "environment", "type": "select", "values": ["development", "production"], "default": "development" }
```

Esses nomes (`/plugins`, `attributes`, `name`, `type`, `values`, `default`) vêm do briefing do projeto e **não mudam**. O formato `{ "id": "kong", "name": "Kong" }`, da lista de provedores, foi uma proposta para preencher o que o briefing não definiu.

### Hipótese: o que o projeto acrescenta ao swagger

Estes pontos não existem no swagger. Estão marcados como **HIPÓTESE** no código, no mock e nesta documentação:

| Hipótese | Detalhe |
|---|---|
| Campo `plugin` no cadastro do gateway | Texto com o `id` do provedor (`"kong"`). Opcional |
| Campo `configuracao` no cadastro do gateway | Objeto `{ nomeDoAtributo: valor }`, validado contra os atributos do provedor. Opcional |
| Corpo de erro `400` com `errors[]` | `{ status, message, timestamp, errors?: [{ campo, mensagem }] }`. O swagger não define corpo de erro |
| Formato dos itens da auditoria | O swagger diz só "objeto livre". O mock devolve `{ id, entidade, entidadeId, acao, usuario, dataHora, detalhes }` |
| Valores de status de pipeline | O swagger tem texto livre. O mock usa `created`, `running`, `success` e `failed` |
| Valores calculados pelo mock | `urlConsultada`, as fórmulas de contagem, os textos de detalhes do banco e o resultado de "verificar" |
| Ator fixo da auditoria | Usuário constante de todo registro de auditoria, porque o mock não tem login |

Os campos `plugin` e `configuracao` são **aditivos**: um cliente que não os conheça continua funcionando. **Funcionam no mock** (que os guarda e valida), mas a **API real da equipe ainda não os define**: o swagger do mentor não os tem, e o que ela faria ao recebê-los é desconhecido (ignorar, recusar ou aceitar). O mock também devolve `backendIds` na resposta do gateway, o que o swagger não traz na resposta (só `backends[]`). A edição precisa saber quais backends estavam vinculados, então o formulário usa `backendIds` se existir e, senão, os `id` de `backends[]`; assim ele funciona com o mock e com uma resposta no formato do swagger.

## Modelo de dois níveis

As duas linhas de trabalho do API Center usam a palavra "gateway" com sentidos diferentes (ADR-GW-03). No projeto elas viram dois níveis:

| Nível | O que é | Exemplo | Origem dos campos |
|---|---|---|---|
| **Provedor** | Tipo de gateway disponível no catálogo, com um esquema de atributos | `kong`, `3scale` | `GET /plugins` e `GET /plugins/{id}/attributes` |
| **Gateway cadastrado** | Instância de um provedor | "Gateway Pagamentos", provedor `kong` | Campos comuns fixos mais o bloco `configuracao` |

Um gateway cadastrado, como o mock o devolve:

```json
{
  "id": 1,
  "nome": "Gateway Pagamentos",
  "contextPath": "/pagamentos",
  "porta": "8080",
  "ativo": true,
  "backendIds": [1, 2],
  "plugin": "kong",
  "configuracao": { "endpoint": "https://kong-admin.empresa.com", "environment": "production" }
}
```

(O objeto real tem mais campos comuns; a lista completa está em [08-gateways-e-formulario.md](08-gateways-e-formulario.md).)

**Regra para decidir onde um campo mora:** se existe em todo provedor, é campo comum, com tipo e validação próprios no cadastro; se varia por fornecedor, é atributo do provedor e vai em `configuracao`.

Consequências assumidas no projeto:

- **O provedor é opcional.** O gateway 3 do mock não tem `plugin`. Um gateway sem provedor é salvo apenas com os campos comuns.
- **O provedor não muda depois de criado.** Na edição, o seletor de provedor fica bloqueado, e o mock responde `400` se um `PUT` trouxer `plugin` diferente do guardado, ou se atribuir um `plugin` a um gateway que não tinha (ADR-GW-03 deixa a troca fora de escopo).
- **Quem valida `configuracao` é a API.** O mock a confere contra o esquema do provedor (detalhes em [03-mock-server.md](03-mock-server.md)); o frontend apenas desenha os campos e envia os valores.

## Navegação pelo hash da URL, sem roteador

A casca do micro-frontend (`App`, em `app.ts`) guarda a tela atual em um signal. O tipo `Tela` e as duas funções que o convertem de e para o hash ficam em `rota.ts`:

```ts
type Tela =
  | { nome: 'gateways' }
  | { nome: 'gateway-detalhe'; id: number }
  | { nome: 'backends' }
  | { nome: 'backend-detalhe'; id: number }
  | { nome: 'form'; id?: number }            // formulário de gateway
  | { nome: 'backend-form'; id?: number };

lerRota('#/gateways/2/editar')              // { nome: 'form', id: 2 }
lerRota('#/backends/3')                     // { nome: 'backend-detalhe', id: 3 }
escreverRota({ nome: 'form', id: 2 })       // '#/gateways/2/editar'
```

| Hash | Tela |
|---|---|
| `#/gateways` | Lista de gateways (padrão) |
| `#/gateways/novo` | Formulário de gateway novo |
| `#/gateways/{id}` | Detalhe do gateway (`id` inteiro positivo) |
| `#/gateways/{id}/editar` | Formulário de edição de gateway |
| `#/backends` | Lista de backends |
| `#/backends/novo` | Formulário de backend novo |
| `#/backends/{id}` | Detalhe do backend |
| `#/backends/{id}/editar` | Formulário de edição de backend |

O `id` precisa começar em 1 a 9 (sem zero à esquerda) e caber em um inteiro seguro do JavaScript. No menu, "Backends" fica ativo também no detalhe e nos formulários de backend.

**Como funciona.** O hash é a **única fonte da verdade**:

1. Ao abrir, o signal `tela` começa com `lerRota(window.location.hash)`. Por isso, abrir o módulo com `#/gateways/2/editar` já mostra o formulário de edição do gateway 2 (deep link).
2. Os botões (menu, Novo, Detalhes, Editar, Voltar, Cancelar, o fim de uma exclusão no detalhe e o fim de um salvamento com sucesso) **não** mexem no signal: escrevem `window.location.hash = escreverRota(tela)`.
3. Um listener de `hashchange` (`fromEvent(window, 'hashchange')` com `takeUntilDestroyed`) relê o hash e atualiza o signal. Ele só lê, nunca reescreve o hash, então não há laço. O mesmo listener cobre o botão voltar e avançar do navegador e um hash editado à mão.
4. Se o hash escrito for igual ao atual, o navegador não dispara o evento, e a tela já está certa (ela sempre vem do hash).

As telas filhas não navegam por conta própria: avisam o pai por eventos (`novo`, `detalhes`, `editar`, `voltar`), e é o `App` que escreve o hash. O modo sem zone.js (zoneless) não atrapalha: o listener em `window` atualiza um signal, e o signal avisa a detecção de mudanças.

**Hash inválido.** Vazio, rota desconhecida, `id` que não é número, ou `id` zero ou negativo mostram a lista de gateways. O projeto **não normaliza** o hash (não o troca por `#/gateways` com `replaceState`): só exibe a lista e deixa a URL como está. É o caminho mais simples, e a URL é da Shell.

**Trocar o `id` no hash.** Com a edição aberta, mudar o hash de `#/gateways/2/editar` para `#/gateways/3/editar` troca só o `id`; o formulário só carrega o gateway uma vez (no `ngOnInit`). Por isso o template envolve o formulário em um `@for` de um item só, com `track` pelo `id`: ao mudar o `id`, o formulário é recriado e carrega o gateway novo. O mesmo vale para os detalhes e para o formulário de backend. Testes cobrem esse caso.

**Gateway do deep link inexistente.** O formulário mostra o erro de carregamento com **Voltar** e **Tentar de novo**. O Voltar escreve `#/gateways` e leva à lista. No detalhe, cada indicador mostra o próprio erro (ver [Indicadores independentes](#indicadores-independentes)).

**Foco ao trocar de tela.** Quando o hash muda, o `h2` da tela nova recebe o foco, para quem usa teclado ou leitor de tela perceber a troca. Um deep link (abrir o módulo já em um hash) **não** move o foco, para o módulo não roubá-lo da página. Detalhes em [09-detalhes-e-backends.md](09-detalhes-e-backends.md#foco-no-título-ao-trocar-de-tela).

**Por que hash e sem `@angular/router`.** O roteador do Angular lê e escreve o caminho da URL e depende do `<base href>` da página. Em um micro-frontend, quem é dona da página é a Shell (ADR-GW-01: a Shell só conhece a tag e a URL). Um roteador dentro do Gateway disputaria a URL com a Shell e poderia quebrar a navegação dela. O hash fica no navegador e não vai ao servidor, então não exige que o servidor responda o `index.html` para cada caminho (fallback).

**Limites assumidos:**

| Limite | Efeito |
|---|---|
| O hash é compartilhado com a Shell | Em um portal com vários micro-frontends e roteamento próprio por hash, os formatos podem colidir. O projeto tem um único módulo, e o Portal atual não usa o hash |
| Hash inválido não é corrigido | A URL continua com o texto inválido enquanto a lista é exibida |
| Cada navegação cria uma entrada no histórico | É o que faz o botão voltar funcionar; também significa que vários cliques criam várias entradas |

Se a Shell passar a oferecer um contrato de navegação (por exemplo, repassar a rota por atributo da tag), essa decisão pode ser revista. Não está implementado.

## Telas e onde cada informação aparece

| Tela (hash) | Componente | Informação | Chamada |
|---|---|---|---|
| `#/gateways` | `GatewayList` | Lista paginada (10 por página), situação, status agregado dos backends (atualizado a cada 30 s) e quantidade de backends; ativar, desativar, excluir | `GET /v1/gateways`, `GET /v1/gateways/{id}/status` (da página visível), `PATCH .../ativar` e `.../desativar`, `DELETE /v1/gateways/{id}` |
| `#/gateways/{id}` | `GatewayDetail` | Dados | `GET /v1/gateways/{id}` |
| | | Status dos backends | `GET /v1/gateways/{id}/status` |
| | | Versão | `GET /v1/gateways/{id}/versao` |
| | | Contagem de endpoints | `GET /v1/gateways/{id}/endpoints/contagem` |
| | | Pipelines e "Consultar status" | `GET /v1/gateways/{id}/pipelines` e `.../pipeline/status?pipelineId=` |
| | | Histórico (sob demanda) | `GET /v1/auditoria/gateways/{id}` |
| `#/gateways/novo` e `.../{id}/editar` | `GatewayForm` | Campos comuns e do provedor | `GET /plugins`, `GET /plugins/{id}/attributes`, `GET /v1/backends?page=0&size=100`, `POST` ou `PUT /v1/gateways` |
| `#/backends` | `BackendList` | Lista paginada (5 por página); excluir | `GET /v1/backends`, `DELETE /v1/backends/{id}` |
| `#/backends/{id}` | `BackendDetail` | Dados | `GET /v1/backends/{id}` |
| | | Saúde e "Verificar agora" | `GET .../status` e `POST .../verificar` |
| | | Versão e "Validar versão" | `GET .../versao` (texto puro) e `GET .../versao/validar` |
| | | Banco de dados | `GET .../db/status` |
| | | Contagem de APIs | `GET .../apis/contagem` |
| | | Pipeline e "Executar pipeline" | `GET .../statuspipe` e `POST .../runpipe?ref=` |
| | | Histórico (sob demanda) | `GET /v1/auditoria/backends/{id}` |
| `#/backends/novo` e `.../{id}/editar` | `BackendForm` | Campos do backend | `GET /v1/backends/{id}` (edição), `POST` ou `PUT /v1/backends` |

Cada tela, seus campos, botões e mensagens estão em [08-gateways-e-formulario.md](08-gateways-e-formulario.md) (gateways) e [09-detalhes-e-backends.md](09-detalhes-e-backends.md) (detalhes, backends e auditoria). Os dados de `GET /v1/gateways/{id}/status` e dos outros indicadores **são calculados pela API** (aqui, pelo mock): o frontend os mostra e não os recalcula. A exceção é a diferença entre `totalBackends` e a soma dos contadores, porque o swagger não tem contador de `DEGRADED`.

### Indicadores independentes

Um **indicador** é uma informação que a tela busca por conta própria (versão, status, contagem, pipeline...). Cada indicador tem a **sua** `Carga` (estado `carregando`, `pronto` ou `erro`, mais o valor) e a **sua** caixa (`app-indicador`):

- Os pedidos saem **em paralelo**, ao abrir o detalhe, e cada caixa mostra "Carregando…" até chegar a resposta.
- Se um falha, só a caixa dele mostra o erro e o botão "Tentar de novo"; os outros indicadores continuam. Vários podem falhar ao mesmo tempo.
- Cada indicador tem o seu "Atualizar", que refaz só o pedido dele.
- O estado aparece em **texto**, nunca só por cor.
- As ações (verificar, executar pipeline, validar versão, consultar pipeline) usam outra classe, a `Acao`, que só roda no clique.

Por que não um estado único para a tela inteira: a tela esperaria o pior indicador, e uma falha escondida em um indicador secundário esconderia os dados. O custo é mais pedidos (cinco ou seis ao abrir um detalhe) e mais estados na tela.

### Auditoria sob demanda

O histórico de auditoria aparece no fim dos dois detalhes, atrás do botão "Ver histórico". O botão é o `@placeholder` de um `@defer (on interaction)`: **só depois do clique** o navegador baixa o chunk (3,45 kB) e o componente pede `GET /v1/auditoria/...`. O formato dos itens é livre no swagger (hipótese do mock) e o mock registra sempre o mesmo usuário fixo. Detalhes em [09-detalhes-e-backends.md](09-detalhes-e-backends.md#auditoria-sob-demanda).

### Carregamento sob demanda (`@defer`)

Quatro telas ficam em `@defer (on immediate)` no `app.html`: o detalhe de gateway, o detalhe de backend, o formulário de gateway e o formulário de backend. Cada uma vira um `chunk-*.js` baixado só quando a tela abre; enquanto o arquivo vem, a pessoa vê "Carregando detalhes…" ou "Carregando formulário…", e, se ele falhar, uma mensagem de erro. As duas **listas** ficam no código inicial. A auditoria usa outro gatilho (`on interaction`). Números do build e consequências para a publicação: [06-web-component.md](06-web-component.md#carregamento-sob-demanda-com-defer).

## Endereço da API por `config.json`

O endereço da API não fica no código. O `main.ts` chama `loadConfig` (em `src/app/config.ts`), que lê o `config.json` que fica **ao lado do `main.js`**, antes de iniciar o Angular, e o `main.ts` entrega o valor ao Angular pelo token `API_URL`:

```json
{"apiUrl":"http://localhost:3001"}
```

| Ponto | Detalhe |
|---|---|
| Fonte | `gateway-config/public/config.json`; o build o copia para `dist/gateway-config/browser/` |
| Resolução | `fetch(new URL('config.json', import.meta.url), { cache: 'no-cache' })`: relativo ao `main.js`, não à página do Portal |
| Validação | `apiUrl` precisa ser texto não vazio, com `http://` ou `https://`; as barras finais são removidas |
| Se faltar ou for inválido | `console.error` e a tag `<gateway-config>` **não é registrada**; a tela não aparece. No Portal, a mensagem de erro vem do Portal, que espera a tag por 5 s |
| Onde mora o código | `src/app/config.ts` (exporta `loadConfig` e `AppConfig`, sem efeito colateral no import); o `main.ts` só o chama |
| Nos testes | `config.spec.ts` cobre o `loadConfig` (13 testes). O token `API_URL` tem o valor padrão `http://localhost:3001` |

Dois cuidados para produção:

- **CORS.** Como o Portal e o `config.json` estão em origens diferentes, o servidor que entrega o arquivo precisa enviar `Access-Control-Allow-Origin`, como já é preciso para o `main.js`.
- **Cache.** Com `outputHashing` desativado, o `main.js` e o `config.json` têm nomes fixos, e o navegador pode servir uma cópia antiga. O `config.json` é pedido com `cache: 'no-cache'`, então o navegador confere com o servidor antes de reaproveitá-lo. O `main.js` não passa por esse pedido: o Nginx deve enviar `Cache-Control: no-cache` nele. Essa configuração do Nginx **não existe** neste repositório (ADR-GW-09).

Detalhes de uso estão em [gateway-config/README.md](../gateway-config/README.md) e [06-web-component.md](06-web-component.md).

## Limites e decisões conhecidos

Registro factual do que o projeto decidiu ou deixou como está.

| Tema | Situação |
|---|---|
| `POST /v1/gateways` responde `200` | Segue o swagger, que não usa `201`. O mock e o frontend tratam `200` como sucesso |
| Tipo de atributo desconhecido | A tela mostra um aviso no campo e mantém os demais; o mock aceita qualquer texto nesse atributo |
| Hash compartilhado com a Shell | Os formatos de rota podem colidir com outro módulo que use hash ([seção acima](#navegação-pelo-hash-da-url-sem-roteador)) |
| Tags digitadas como texto | Um campo de texto com tags separadas por vírgula (`pagamento, producao`); o swagger exige só uma lista de textos de até 100 caracteres. Evita um componente de chips |
| Seletor de backends | Mostra só os 100 primeiros (`page=0&size=100`). Se houver mais, os demais não podem ser vinculados pela tela |
| `backend.gatewayId` defasado | O mock **não** o sincroniza com o `backendIds` do gateway: vincular, desvincular ou excluir um backend não altera o `gatewayId` dos backends, e o `POST` de backend não o cria |
| Indicadores e ações simulados | O mock calcula status, contagens, `urlConsultada` e textos de banco com regras próprias; a API real fará diferente. Consultar o status de um pipeline **avança o pipeline** (um `GET` com efeito colateral, que uma API real não teria) |
| `plugin` e `configuracao` | Funcionam no mock (guardados e validados contra o esquema do provedor). A **API real da equipe ainda não os define**: o swagger do mentor não os tem |
| Auditoria | Formato livre (hipótese); o ator é fixo; o histórico é em memória no mock |
| Só o `nome` é obrigatório no formulário de backend | O `POST` exige também `gitlabId`: o `400` aparece por campo abaixo do formulário |
| Exclusão de backend | O mock remove o id de `backendIds` dos gateways; uma API real pode fazer outra coisa |
| Peso do build | Os detalhes e os formulários são carregados com `@defer`: o `main.js` tem 31,97 kB e o inicial soma 312,88 kB (abaixo do aviso de 500 kB, sem aviso de budget); o `main.js` chegou a ter 567,4 kB antes do `@defer`. Em compensação, a publicação precisa servir também os `chunk-*.js` ([06-web-component.md](06-web-component.md#carregamento-sob-demanda-com-defer)) |
| `config.json` | Depende de CORS e de cache (seção acima). Sem ele válido, a tag não é registrada |
| Portal espera a tag por 5 s | O limite é fixo. Um micro-frontend que leve mais que isso para registrar a tag recebe a mensagem de erro, mesmo que registre depois |
| Mock rejeita `null` em campo opcional | Responde `400` ("Deve ser texto"); a API real pode divergir |
| Mock não aplica default a `ativo` | `POST` sem `ativo` guarda o gateway sem o campo, e a lista mostra "Inativo" |
| `?size=` e `?page=` vazios no mock | `size=` vira `400`; `page=` vira a página 0 |
| `backendIds: []` | Aceito pelo mock e pelo formulário. No swagger o campo é obrigatório no `POST` como propriedade, não como lista com itens: o formulário sempre o envia (pode ser `[]`) |
| Campos IP, porta e numéricos na edição | Não podem ser apagados: vazios, não vão no `PUT`, e o mock mantém o valor guardado ([08-gateways-e-formulario.md](08-gateways-e-formulario.md)) |
| Sem autenticação e sem persistência | O mock não valida `Authorization` e guarda tudo em memória |

## Fora do escopo

Pelo ADR do Gateway (seção 8), ficam fora desta entrega, por dependerem de decisões e de equipes externas:

| Item | Referência |
|---|---|
| Gateway Core e plugins reais (a interface de plugin, SPI) | ADR-GW-04. O catálogo de provedores sai de arquivos JSON |
| Aplicação da configuração em Kong e 3scale | ADR-GW-05 (a tela descreve e coleta valores; o mock os guarda e valida contra o esquema, mas não aplica nada) |
| Autenticação, Keycloak e envio do token | ADR-GW-07 |
| Credenciais de provedor (somente de escrita) | ADR-GW-07 |
| Docker, Nginx e manifestos | ADR-GW-09 |
| Tudo o que pertence ao Tag | ADR-GW-06 |
| Rotas do swagger no singular (`/v1/backend...`) | Duplicatas das rotas no plural; de fora de propósito |

**Fronteira com o Tag:** a randomização e a distribuição temporal das requisições (por exemplo, espalhar 150 mil execuções ao longo do tempo) pertencem ao **Tag**. O Gateway, no máximo, fornece contexto, como o `rateLimit` de um gateway. Um campo novo no formulário de provedor é Gateway; um intervalo de randomização é Tag.

Esta lista existe para que a ausência não seja lida como esquecimento.

## Metadado e valor

| Nível | Exemplo | Função |
|---|---|---|
| Metadado | "Existe um campo `endpoint`, do tipo `url`" | Diz ao Angular o que desenhar |
| Valor | `"https://kong.exemplo.local"` | É o que a pessoa preenche |

"Dinâmico" descreve a tela, não os dados. Kong e 3scale precisam existir em algum lugar, e esse lugar é a API. A diferença está em quem conhece esses nomes:

| Abordagem | Onde "Kong" aparece | Para adicionar um gateway |
|---|---|---|
| Fixa | No código da tela | Alterar o Angular e publicar de novo |
| Dinâmica | Só nos dados da API | Adicionar dados na API |

## Identificação e token

O token do Keycloak funciona como um crachá digital: a pessoa faz login uma vez, e cada chamada à API o apresenta no cabeçalho.

```text
1. A pessoa faz login no Keycloak pela Shell
2. O Keycloak entrega o token à Shell
3. Cada chamada da tela envia: Authorization: Bearer <token>
4. A API confere o token e sabe quem está pedindo
```

O token não fica no formulário porque expira, pertence à pessoa e não ao gateway, e é uma credencial. Na Shell de referência, o token ainda não é entregue aos micro-frontends, então a Shell mínima do projeto precisará construir essa conexão. Hoje, a tela **não envia** o cabeçalho `Authorization`.

## Questões em aberto

**Dependem de validação com a equipe responsável pela API:**

1. Em qual API e entidade a configuração dinâmica deve ficar?
2. Como as tags com UUID do Swagger se relacionam com as `tags: string[]` do gateway?
3. Por que `/v1/backends` aparece em APIs diferentes, com modelos diferentes?
4. A identificação é só o login pelo Keycloak, ou a tela precisa de um campo para uma credencial do gateway?
5. O cluster de produção é o OpenShift, plataforma baseada em Kubernetes? Ainda não foi confirmado.
6. Os campos `plugin` e `configuracao`, o corpo de erro `400` com `errors[]` e o formato da auditoria (ver [Hipótese: o que o projeto acrescenta ao swagger](#hipótese-o-que-o-projeto-acrescenta-ao-swagger)) são aceitos pela equipe da API?
7. Quais são os valores reais de status de pipeline, e como a API calcula status agregado, versão, contagens e a validação de versão? O mock só inventa regras.

**Dependem de conferência na documentação oficial:** os termos `adminPortal`, `deployment`, `hosted` e `self-managed` do mock do 3scale, que foram escritos de memória.

## Resumo

A Shell autentica o usuário e lê uma lista de micro-frontends. O navegador baixa o código de cada um e registra a tag correspondente. Esse código roda na página e chama a API. Neste projeto, a API informa os provedores e os campos de cada um, e a tela os desenha a partir desses metadados dentro do formulário de cadastro de gateway. Por isso, um provedor novo muda os dados, não o código da tela. Os detalhes de gateway e de backend mostram vários indicadores independentes, e a auditoria só é buscada sob demanda. A API é o mock, que guarda `plugin` e `configuracao` e responde o contrato usado pelo frontend. Gateway Core (com a interface de plugin), aplicação da configuração nos provedores, autenticação, Docker e Tag estão fora do escopo.
