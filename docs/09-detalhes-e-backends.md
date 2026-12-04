# Detalhes, backends e auditoria

Este documento explica as telas que mostram **um** gateway ou **um** backend por inteiro, o formulário de backend, a auditoria e as peças que elas compartilham: o componente `app-indicador`, as classes `Carga` e `Acao` e o foco no título. Os arquivos ficam em `gateway-config/src/app/features/` (`gateways/`, `backends/`, `auditoria/`, `indicador/` e `carga.ts`) e em `gateway-config/src/app/foco-no-titulo.ts`.

A lista de gateways, o formulário de gateway e o `DynamicConfig` estão em [08-gateways-e-formulario.md](08-gateways-e-formulario.md). As rotas (hash da URL) estão em [01-arquitetura.md](01-arquitetura.md#navegação-pelo-hash-da-url-sem-roteador), e o servidor que responde às chamadas, em [03-mock-server.md](03-mock-server.md).

> **Sobre a verificação:** o comportamento descrito aqui foi conferido nos testes automatizados (`gateway-detail.spec.ts`, `backend-detail.spec.ts`, `backend-form.spec.ts`, `backend-list.spec.ts`, `auditoria-historico.spec.ts`, `carga.spec.ts`, `indicador.spec.ts`, `app.spec.ts` e os specs dos services). Além disso, foi **visto no Chrome**, com o Portal, o módulo e o mock rodando: a lista e o detalhe de gateway; o detalhe de backend com os indicadores (saúde, versão, validação de versão, banco, contagem de APIs e pipeline); a ação verificar; a execução de pipeline; o formulário de backend com o erro `400` por campo (`gitlabId` obrigatório no `POST`); criar, editar e excluir backend; a auditoria mantendo o histórico de um backend excluído; e o foco no `h2` ao trocar de tela. O que não está nessa lista **não** foi visto no navegador com o mock.

> **Premissa do mock:** o formato dos itens da auditoria, os valores de status de pipeline (`created`, `running`, `success`, `failed`), o campo `plugin` mostrado como "Provedor" no detalhe do gateway e o corpo de erro `400` com `errors[]`. O swagger do mentor não os define. Os textos de "Banco de dados", as fórmulas de contagem e o campo `urlConsultada` também são regras do mock (ver [03-mock-server.md](03-mock-server.md#o-que-o-mock-simula-e-uma-api-real-faria-diferente)).

## Mapa das peças

```text
app.ts / app.html                       a tela vem do hash; cada tela nova fica em um @defer
  ├── gateway-list                      botão Detalhes (novo)
  ├── backend-list                      Novo backend, Detalhes, Editar e Excluir (novos)
  ├── gateway-detail  (@defer)          cinco indicadores (dados, status, versão, contagem, pipelines) + auditoria
  ├── backend-detail  (@defer)          seis indicadores + ações + auditoria
  ├── backend-form    (@defer)          cadastro e edição de backend
  └── gateway-form    (@defer)          (ver 08)

indicador/indicador.ts                  app-indicador: a caixa de cada indicador
carga.ts                                classes Carga<T> e Acao<T>
auditoria/auditoria-historico.ts        histórico, carregado com @defer (on interaction)
auditoria.service.ts / auditoria.model.ts
pipeline.model.ts                       GitLabPipelineDTO (gateway e backend)
foco-no-titulo.ts                       PedidoDeFoco e a diretiva appFocoNoTitulo
```

Como nas outras telas, quem decide para onde ir é o `App`. Os componentes avisam o pai por eventos de saída (`output`), e o `App` escreve o hash:

| Componente | Evento | Quando |
|---|---|---|
| `GatewayList` | `detalhes` (com o `id`) | Clique em "Detalhes" |
| `BackendList` | `novo` | Clique em "Novo backend" |
| `BackendList` | `detalhes` e `editar` (com o `id`) | Cliques em "Detalhes" e "Editar" |
| `GatewayDetail` | `voltar` | Clique em "Voltar" |
| `BackendDetail` | `voltar` | "Voltar" e depois de excluir |
| `BackendDetail` | `editar` (com o `id`) | Clique em "Editar" |
| `BackendForm` | `voltar` | Salvar com sucesso e "Cancelar" |

O link da tabela "Status dos backends", no detalhe do gateway, é um `<a href>` comum para `#/backends/{id}`. O endereço vem de `escreverRota`, o único lugar que conhece o formato dos hashes.

## Peças reutilizáveis

### `app-indicador`: a caixa de um indicador

Um **indicador** é uma informação que a tela busca por conta própria na API, como a versão ou o status. O `Indicador` só **desenha**: recebe um título e um estado, e mostra o conteúdo ou a mensagem do estado. Quem busca os dados é a tela que o usa.

```html
<app-indicador titulo="Versão" [estado]="versao.estado()" (tentar)="versao.carregar()">
  <p>Versão no GitLab: {{ v.versaoGitlab }}</p>   <!-- só aparece quando pronto -->
</app-indicador>
```

| Entrada ou saída | Função |
|---|---|
| `titulo` (`input`, obrigatório) | Texto do `h3` da caixa |
| `estado` (`input`, obrigatório) | `'carregando'`, `'pronto'` ou `'erro'` |
| `tentar` (`output`) | Emitido ao clicar em "Tentar de novo"; o pai decide o que fazer (em geral, buscar de novo) |

| Estado | O que a pessoa vê |
|---|---|
| `carregando` | "Carregando…" (`role="status"`) |
| `erro` | "Erro: não foi possível carregar este indicador." (`role="alert"`) e o botão "Tentar de novo" |
| `pronto` | O conteúdo colocado dentro da tag (`<ng-content />`) |

O estado **sempre aparece em texto**, nunca só por cor. Os botões "Atualizar" e as ações (como "Verificar agora") ficam **dentro** do conteúdo, então só existem quando o indicador está pronto. Por isso o "Executar pipeline" do backend fica fora de um indicador (ver [Detalhe do backend](#detalhe-do-backend)).

### `Carga<T>`: o estado de um indicador

Cada indicador tem a **sua** `Carga`, um objeto com dois signals (`estado` e `valor`) e dois métodos:

```ts
protected readonly versao = new Carga<GatewayVersionDTO>(
  () => this.gatewayService.versao(this.id()),   // uma função: cada carregar() faz um pedido novo
  this.destroyRef,
);

this.versao.carregar();    // busca; estado: carregando -> pronto (ou erro)
this.versao.definir(novo); // usa um valor que a tela já tem, sem pedir de novo
```

(Trecho simplificado; o código completo está em `features/carga.ts`.)

| Ponto | Detalhe |
|---|---|
| Por que um objeto por indicador | Um indicador que falha não afeta os outros: cada caixa tem o seu estado e o seu "Tentar de novo" |
| `buscar` é uma função | Um `Observable` pronto seria subscrito uma vez; com a função, cada `carregar()` cria um pedido novo |
| Pedido anterior | `carregar()` cancela (`unsubscribe`) o pedido anterior ainda em andamento: com dois cliques seguidos em "Atualizar", uma resposta atrasada não sobrescreve a mais nova |
| Durante a recarga | O estado volta a `carregando` e o valor antigo é mantido, mas a caixa mostra só "Carregando…" até chegar o valor novo |
| `definir(valor)` | Para quando uma ação já devolveu o valor novo (por exemplo, "Verificar agora" devolve a saúde): a tela usa a resposta direto |
| Ao destruir a tela | `takeUntilDestroyed(destroyRef)` encerra a assinatura |

### `Acao<T>`: o estado de um botão

Uma **ação** é algo que só acontece quando a pessoa clica: verificar, validar versão, executar pipeline, consultar um pipeline, excluir. A `Acao` guarda o andamento e o resultado de **uma** ação:

| Signal | Significado |
|---|---|
| `executando` | `true` enquanto o pedido está em andamento (a tela desabilita o botão e troca o texto, como "Verificando...") |
| `resultado` | Resposta do último sucesso; volta a `null` quando uma nova tentativa começa |
| `erro` | Mensagem de erro do último fracasso, ou `null` |

```ts
this.verificacao.executar(
  this.backendService.verificar(this.id()),       // o pedido
  () => 'Não foi possível verificar o backend.',  // mensagem se falhar
  (status) => this.saude.definir(status),         // o que fazer ao terminar com sucesso
);
```

Com uma ação em andamento, um segundo `executar` é **ignorado** (sem clique duplo). A mensagem de erro é montada por uma função que recebe a falha, para a tela escolher o texto: por exemplo, o `400` do "Executar pipeline" vira "O ref informado é inválido...".

**Carga e Acao são duas classes** porque o ciclo de vida é diferente: a `Carga` roda sozinha ao abrir a tela e guarda um valor que continua na tela; a `Acao` só roda no clique e guarda o resultado de uma tentativa. O custo é ter dois conceitos parecidos para ler.

### Foco no título ao trocar de tela

Quem usa teclado ou leitor de tela precisa perceber que a tela mudou. Sem tratamento, depois de clicar em "Detalhes" o foco continuaria no botão que já saiu da página.

| Peça | Papel |
|---|---|
| `PedidoDeFoco` (serviço, `providedIn: 'root'`) | Guarda um booleano, `pendente` |
| `App` | Marca `pendente = true` no listener de `hashchange`, antes de trocar a tela |
| `FocoNoTitulo` (diretiva `appFocoNoTitulo`) | No `h2` de cada tela: depois da primeira renderização (`afterNextRender`), se `pendente` for `true`, zera o pedido e chama `focus()` no título |

O `h2` de cada tela tem `tabindex="-1"`, que permite receber foco por código sem entrar na ordem do Tab.

```text
1. Clique em "Detalhes"  ->  o hash muda  ->  hashchange
2. O App marca pendente = true e troca a tela
3. O @defer carrega a tela; o novo h2 nasce
4. A diretiva vê pendente = true, zera e foca o h2
```

Regras que isso garante:

- **Deep link não rouba o foco.** Ao abrir o módulo já com `#/backends/2`, `pendente` é `false`: o módulo não puxa o foco da página que o hospeda (o Portal).
- **Funciona com `@defer`.** O título só nasce depois que o chunk baixa, e o pedido espera por ele.
- **Botão voltar do navegador** também move o foco, porque também dispara `hashchange`.
- **"Atualizar" de um indicador não mexe no foco**: a tela não troca.

Os testes de `app.spec.ts` (grupo "foco ao trocar de tela") cobrem esses quatro casos, e o foco no `h2` foi visto no Chrome.

## Detalhe do gateway

Rota `#/gateways/{id}`, componente `GatewayDetail`. Ao abrir, ele dispara **cinco** pedidos independentes, um por `Carga`:

| Indicador | Chamada | O que mostra |
|---|---|---|
| Dados | `GET /v1/gateways/{id}` | Nome, situação (Ativo ou Inativo), provedor (`plugin`, ou `—`), context path, host:porta, endereço IP, ID no GitLab, rate limit, tags, descrição |
| Status dos backends | `GET /v1/gateways/{id}/status` | Status agregado, os contadores e uma tabela com cada backend (nome com link para o detalhe, status, última verificação) |
| Versão | `GET /v1/gateways/{id}/versao` | "Versão no GitLab: ..." |
| Contagem de endpoints | `GET /v1/gateways/{id}/endpoints/contagem` | "Backends vinculados: N (fonte: ...)" |
| Pipelines | `GET /v1/gateways/{id}/pipelines` | Tabela com número, status, ref e data de atualização, com o botão "Consultar status" em cada linha |

A auditoria é carregada à parte ([Auditoria sob demanda](#auditoria-sob-demanda)). O botão "Voltar" leva à lista. A tela **não tem** "Editar": a edição parte da lista.

Detalhes que costumam surpreender:

- **Contadores que não fecham.** O swagger tem `totalUp`, `totalDown` e `totalUnknown`, mas **não** tem contador de `DEGRADED`. Quando a soma dos três é menor que `totalBackends`, a tela acrescenta "e N em outro estado (por exemplo, DEGRADED)". Quando fecha, não diz nada.
- **Sem backends vinculados**, a tabela é trocada por "Nenhum backend vinculado.". Sem pipelines, aparece "Nenhum pipeline para este gateway.".
- **"Consultar status" de um pipeline.** Chama `GET /v1/gateways/{id}/pipeline/status?pipelineId=N`, troca **só aquela linha** pelo pipeline devolvido e escreve "Pipeline N: status X." (`role="status"`). É uma única `Acao`: com uma consulta em andamento, os botões de todas as linhas ficam desabilitados. Se a consulta falhar, a mensagem aparece abaixo da tabela, e a tabela continua.
- **No mock, essa consulta tem efeito colateral:** cada chamada **avança** o pipeline um passo (`created`, `running`, `success`). Clicar duas vezes em "Consultar status" pode mostrar dois status diferentes. Uma API real não faria isso em um `GET`.
- Cada indicador tem o seu "Atualizar", que refaz só o pedido dele.

## Detalhe do backend

Rota `#/backends/{id}`, componente `BackendDetail`. Ao abrir, dispara **seis** pedidos independentes. No cabeçalho ficam os botões "Voltar", "Editar" e "Excluir".

| Indicador | Chamada | O que mostra | Ação na caixa |
|---|---|---|---|
| Dados | `GET /v1/backends/{id}` | Nome, número da API, ambiente, status, versão, responsável, ID no GitLab, as cinco URLs (base, health check, repositório, documentação e logs), stack, tags técnicas, descrição | Atualizar |
| Saúde | `GET /v1/backends/{id}/status` | Último status, última verificação e detalhes do erro | **Verificar agora** |
| Versão | `GET /v1/backends/{id}/versao` | "Versão no GitLab: ..." | **Validar versão** |
| Banco de dados | `GET /v1/backends/{id}/db/status` | Status, detalhes, URL consultada, data da consulta | Atualizar |
| Contagem de APIs | `GET /v1/backends/{id}/apis/contagem` | Endpoints, operações, URL consultada, fonte | Atualizar |
| Pipeline | `GET /v1/backends/{id}/statuspipe` | Número, status, ref e data do pipeline mais recente | Atualizar status |

Além dos indicadores, há a seção **Executar pipeline** e a auditoria.

### Ações

| Botão | Chamada | O que acontece |
|---|---|---|
| Verificar agora | `POST /v1/backends/{id}/verificar` | A API verifica, **grava** o resultado no backend e devolve a saúde nova. A tela a usa direto (`saude.definir`) e escreve "Verificação concluída: X." É um `POST` porque grava; por isso não é um `GET` |
| Validar versão | `GET /v1/backends/{id}/versao/validar` | Escreve "As versões concordam: entidade X, GitLab Y." ou "As versões divergem: ..." (o resultado é dito em texto, não só por cor) |
| Executar pipeline | `POST /v1/backends/{id}/runpipe?ref=...` | Cria um pipeline e o mostra no indicador "Pipeline" (`pipeline.definir`), com "Pipeline N criado na ref R (status: created)." |
| Excluir | `DELETE /v1/backends/{id}` | Pede confirmação (`window.confirm`); com sucesso, volta para a lista. Se falhar, escreve a mensagem no alto da tela e continua nela |
| Editar | (nenhuma) | Avisa o pai, que abre `#/backends/{id}/editar` |

Em cada ação, o botão fica desabilitado e muda de texto enquanto o pedido está em andamento ("Verificando...", "Validando...", "Executando...", "Excluindo..."), e uma falha aparece em `role="alert"` **sem derrubar** o indicador.

**A versão é texto puro.** O swagger define a resposta de `/versao` como `string`, não JSON. Por isso o service usa `responseType: 'text'`, e o indicador mostra "Versão no GitLab" mesmo quando o texto vem vazio (aparece `—`).

**Backend sem pipeline não é erro.** Para um backend que nunca teve pipeline, a API responde `404` em `statuspipe`. O indicador "Pipeline" transforma esse `404` (e só ele) em "valor `null`" e mostra "Este backend ainda não tem pipeline."; qualquer outro erro continua sendo erro do indicador.

**Por que "Executar pipeline" fica fora do indicador.** O indicador só mostra o conteúdo quando está pronto. Um backend sem pipeline, ou com a consulta falhando, é justamente o caso em que a pessoa precisa do botão. Por isso a seção fica separada, sempre visível.

**O campo `ref`.** Começa em `main` (a API também usa `main` quando o `ref` não é enviado), é enviado sem espaços nas pontas, e um `ref` vazio chega à API como `ref=`, que responde `400`. A tela traduz o `400` para "O ref informado é inválido. Informe uma branch ou tag, como main.". Outros erros viram "Não foi possível executar o pipeline.".

**No mock, "Atualizar status" avança o pipeline** (mesmo efeito colateral do gateway). Executar um pipeline e clicar três vezes em "Atualizar status" mostra `created`, `running` e `success`.

## Listas

### Lista de gateways: o botão Detalhes

A lista ganhou o botão **Detalhes**, antes de Editar, Ativar ou Desativar e Excluir. Os demais botões estão em [08-gateways-e-formulario.md](08-gateways-e-formulario.md#lista-de-gateways).

### Lista de backends

A tela pede `GET /v1/backends?page=N&size=5` (5 itens por página) e mostra Nome, API (`apiNumero`), Ambiente, Status e Versão. Campo ausente aparece como `—`.

| Botão | Onde | O que faz |
|---|---|---|
| Novo backend | Cabeçalho | Abre `#/backends/novo` |
| Detalhes | Em cada linha | Abre `#/backends/{id}` |
| Editar | Em cada linha | Abre `#/backends/{id}/editar` |
| Excluir | Em cada linha | Pede confirmação, chama `DELETE` e recarrega **a página atual** |

- Se o backend excluído era o **único item de uma página que não é a primeira**, a lista volta uma página (senão mostraria uma página vazia).
- A exclusão é uma `Acao` única da lista: **enquanto uma exclusão está em andamento, Editar e Excluir ficam desabilitados em todas as linhas**. (A lista de gateways, ao contrário, desabilita só a linha ocupada: lá várias ações podem rodar ao mesmo tempo.)
- Se a exclusão falhar, "Não foi possível excluir o backend." aparece acima da tabela e a lista continua como estava.
- "Anterior" e "Próxima" funcionam como antes: um `Subject` com `switchMap` descarta a resposta de uma página antiga se a pessoa pedir outra antes dela chegar. O `BackendService` aceita os filtros `ambiente` e `status`, mas a tela **não os oferece**.
- Excluir um backend no mock **remove o id dele de `backendIds` dos gateways** que o vinculavam. O `gatewayId` de outros backends não muda (ver [Limites conhecidos](#limites-conhecidos)).

## Formulário de backend

Rotas `#/backends/novo` e `#/backends/{id}/editar`, componente `BackendForm`. O mesmo componente serve ao cadastro e à edição (título "Novo backend" ou "Editar backend"), como no formulário de gateway. Na edição, a tela mostra uma barra de progresso até `GET /v1/backends/{id}` responder e preenche os campos; se falhar, mostra "Não foi possível carregar o backend." com "Voltar" e "Tentar de novo". No cadastro, não pede nada à API ao abrir.

### Campos e validações

Os limites de tamanho vêm do swagger (`BackendCreateDTO`).

| Campo | Rótulo na tela | Controle | Validação na tela |
|---|---|---|---|
| `nome` | Nome | texto | **Obrigatório**, até 100 caracteres |
| `apiNumero` | Número da API | texto | Sem limite |
| `versao` | Versão | texto | Até 20 |
| `gitlabId` | ID no GitLab | número | Inteiro (padrão `^-?\d+$`); pode ficar vazio |
| `status` | Status | `select` | `UP`, `DOWN`, `DEGRADED` ou `UNKNOWN` (começa em `UNKNOWN`) |
| `ambiente` | Ambiente | `select` | `DEV`, `HML` ou `PRD` (começa em `DEV`) |
| `responsavel` | Responsável | texto | Até 20 |
| `descricao` | Descrição | texto (campo largo) | Até 255 |
| `baseUrl`, `urlHealthCheck`, `urlRepo`, `urlDocumentacao`, `urlLogs` | URL base, URL de health check, URL do repositório, URL da documentação, URL de logs | texto (`type="url"`) | Até 255; o formato **não** é conferido |
| `stack` | Stack (separada por vírgula) | texto | Sem limite; vira lista |
| `techTags` | Tags técnicas (separadas por vírgula) | texto | Sem limite; vira lista |

- **Na tela, só o `nome` é obrigatório** (decisão do dono do projeto). No swagger, o `POST` exige 15 campos; os que a tela deixa em branco vão como texto vazio, que o swagger aceita (`minLength 0`).
- **Stack e tags como texto**, separadas por vírgula, como as tags do gateway: o formulário separa por vírgula, remove espaços e descarta itens vazios.
- **Não aparecem na tela:** `ultimoStatus`, `detalhesErro` e `dataUltimaVerificacao` (quem os atualiza é o "Verificar agora"), e `id` e `gatewayId` (a API os ignora no corpo).
- Cada campo mostra a mensagem em português depois de ser tocado ("Campo obrigatório.", "Use no máximo N caracteres.", "Informe um número inteiro."), e "Salvar" marca todos como tocados quando há erro.

### O que é enviado, e o `gitlabId`

`montarDados` monta o corpo do `POST` (cadastro) ou do `PUT` (edição):

| Regra | Efeito |
|---|---|
| Texto vazio | Vai como `""`. Na edição, é o que permite **apagar** um valor |
| `gitlabId` vazio | **Não vai**: é um número, e não existe "número vazio" |
| `stack` e `techTags` | Sempre vão (lista vazia se não houver itens) |
| `status` e `ambiente` | Sempre vão |

Um cadastro só com o nome gera, então, um `POST` sem `gitlabId`. O swagger exige o `gitlabId` na criação, e o mock responde:

```json
{
  "status": 400,
  "message": "Dados inválidos",
  "timestamp": "2026-12-03T19:43:57Z",
  "errors": [ { "campo": "gitlabId", "mensagem": "Campo obrigatório" } ]
}
```

A tela mostra esse erro **por campo**, abaixo do formulário: a mensagem ("Dados inválidos") e uma lista `gitlabId: Campo obrigatório`. Foi visto no Chrome. O formulário aceita deixar o campo vazio de propósito: assim a regra do servidor aparece na tela, em vez de ser repetida no frontend. No código, isso exige um `as BackendCreateDTO` no `POST` (o tipo exige `gitlabId`, a tela pode não ter), com um comentário explicando.

Na edição, o `gitlabId` vazio também não vai, e o `PUT` do mock mantém o valor guardado (merge raso): **apagar o `gitlabId` na edição não tem efeito**.

### Tratamento de erros ao salvar

| Resposta | O que a tela mostra |
|---|---|
| `400` com `{ message, errors[] }` | A `message` (ou "Os dados enviados são inválidos.") e, abaixo, `campo: mensagem` para cada item de `errors`. O `campo` é o nome da API (`gitlabId`), não o rótulo da tela |
| Qualquer outro erro (rede, `404`, `500`) | "Não foi possível salvar o backend. Tente de novo." |

O que a pessoa digitou **permanece** depois de um erro, e o erro anterior some ao tentar de novo. Com sucesso, o formulário emite `voltar` e o `App` abre a **lista de backends** (também depois de editar, não o detalhe). O botão continua desabilitado até a troca de tela, o que evita envio duplo.

> **Premissa do mock:** o formato `errors: [{ campo, mensagem }]`. Se a API real devolver outro, só `descreverFalha` (em `backend-form.ts`) e o equivalente em `gateway-form.ts` precisam mudar.

## Auditoria sob demanda

A auditoria é o histórico de mudanças de um gateway ou de um backend. O componente `AuditoriaHistorico` (`<app-auditoria-historico entidade="gateway|backend" [id]="id">`) aparece no fim das duas telas de detalhe, dentro de um `@defer (on interaction)`:

```html
@defer (on interaction) {
  <app-auditoria-historico entidade="backend" [id]="id()" />
} @placeholder {
  <button mat-button type="button">Ver histórico</button>
} @loading { ... } @error { ... }
```

O botão do `@placeholder` é o **gatilho**: `on interaction` espera um clique (ou tecla) no placeholder. Só então o navegador baixa o código do histórico (um chunk de 3,45 kB) e o componente nasce e **busca os dados** (`GET /v1/auditoria/gateways/{id}` ou `/backends/{id}`). Quem não clica em "Ver histórico" não paga nem o arquivo nem o pedido.

| Estado | O que a pessoa vê |
|---|---|
| Carregando | "Carregando histórico…" |
| Erro | "Erro: não foi possível carregar o histórico." e "Tentar de novo" |
| Vazio | "Nenhum registro no histórico." |
| Pronto | Tabela com Data, Ação, Usuário e Detalhes, e o botão "Atualizar" |

- **O formato é livre.** No swagger, cada item é um objeto sem campos definidos. O componente lê `dataHora`, `acao`, `usuario` e `detalhes`, e mostra `—` no que faltar. **Premissa do mock:** esses nomes são os que o mock devolve (ver [03-mock-server.md](03-mock-server.md#auditoria)).
- **No mock**, o usuário de todo registro é o ator fixo (não há login), e o histórico fica em memória. Um backend excluído continua com histórico, e isso foi visto no Chrome.
- O botão "Ver histórico" some depois do clique: o componente o substitui.

## Testes

| Arquivo | O que protege |
|---|---|
| `carga.spec.ts` | `Carga` (estados, erro, recarga, resposta atrasada ignorada, `definir`) e `Acao` (resultado, erro, clique duplo, limpeza entre tentativas) |
| `indicador.spec.ts` | Os três estados, `role="alert"` no erro, `tentar` emitido uma vez por clique |
| `gateway-detail.spec.ts` | Cada indicador, contadores que não fecham (`DEGRADED`), indicadores independentes (falhas simultâneas, "Tentar de novo", "Atualizar"), consulta de pipeline, auditoria |
| `backend-detail.spec.ts` | Indicadores, versão como texto, backend sem pipeline (`404`), verificar, validar versão, executar pipeline (ref padrão, `400`), editar e excluir, auditoria |
| `backend-form.spec.ts` | Cadastro (só o nome obrigatório, limites, `gitlabId` inteiro, corpo do `POST`, envio duplo, erro `400` por campo) e edição (preenchimento, `PUT`, apagar texto, falhas) |
| `backend-list.spec.ts` | Colunas, estados, botões, exclusão (confirmação, recarga, volta de página, erro), paginação |
| `auditoria-historico.spec.ts` | Busca ao nascer, rota por entidade, tabela, vazio, erro, "Atualizar" |
| `backend.service.spec.ts`, `gateway.service.spec.ts`, `auditoria.service.spec.ts` | Método, URL, parâmetros e corpo de cada chamada (inclusive `responseType: 'text'` da versão) |
| `app.spec.ts` e `rota.spec.ts` | Os novos hashes, os botões que os escrevem e o foco no título |

`npx ng test --watch=false` roda **294 testes em 17 arquivos**. Os testes simulam a API com `HttpTestingController`: **não** substituem olhar a tela no navegador.

## Limites conhecidos

| Limite | Detalhe |
|---|---|
| `gatewayId` do backend defasado | O mock não o sincroniza com `backendIds`: vincular, desvincular ou excluir não o altera, e o `POST` de backend não cria `gatewayId` |
| Só o nome é obrigatório na tela | O `gitlabId` vazio gera `400` no cadastro; o erro aparece por campo abaixo do formulário, não dentro do campo |
| Gateway sem botão Editar no detalhe | A edição parte da lista |
| Efeito colateral nas consultas de pipeline | No mock, `statuspipe` e `pipeline/status` avançam o pipeline |
| Auditoria em formato livre | Hipótese; a API real pode devolver outros campos |
| Ator fixo | O mock registra sempre o mesmo usuário; o usuário real depende da integração com o Keycloak (fora do escopo) |
| Sem filtros na lista de backends | O service aceita `ambiente` e `status`; a tela não |
| Exclusão por `window.confirm` | Diálogo nativo, não um componente próprio |
| Textos de banco, contagens e `urlConsultada` | Definidos pelo mock; uma API real devolve outros valores |
| Indicadores sem atualização automática | Só mudam quando a pessoa clica em "Atualizar" ou depois de uma ação |

## Glossário

- **Indicador:** informação de um gateway ou backend que a tela busca por conta própria (versão, status, contagem, pipeline), mostrada dentro de um `app-indicador`.
- **`Carga`:** classe que guarda o estado e o valor de um indicador.
- **`Acao`:** classe que guarda o andamento e o resultado de uma ação disparada por botão.
- **Efeito colateral:** mudança no servidor causada por uma chamada que não deveria mudar nada (aqui, um `GET` que avança o pipeline no mock).
- **`@defer (on interaction)`:** bloco do Angular que só carrega e mostra o conteúdo depois que a pessoa interage com o `@placeholder`.
- **`role="status"` e `role="alert"`:** atributos que fazem leitores de tela anunciarem um texto que aparece na página; `alert` é mais urgente, usado em erros.
- **`tabindex="-1"`:** permite que um elemento receba foco por código, sem entrar na ordem do Tab.
- **Deep link:** endereço que abre direto uma tela específica, como o detalhe de um backend.
- **Merge raso:** combinar objetos substituindo cada campo inteiro (usado no `PUT` do mock).
