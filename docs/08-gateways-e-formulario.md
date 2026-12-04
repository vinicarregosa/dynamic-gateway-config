# Gateways e formulário

Este documento explica as telas que cuidam dos gateways cadastrados: a lista de gateways e o formulário de cadastro e edição, com o componente `DynamicConfig` (em `features/dynamic-config/`) reaproveitado dentro dele. Os arquivos ficam em `gateway-config/src/app/features/gateways/`. O detalhe do gateway, o detalhe e o formulário de backend, a lista de backends e a auditoria estão em [09-detalhes-e-backends.md](09-detalhes-e-backends.md). O modelo de dois níveis (provedor e gateway cadastrado) está em [01-arquitetura.md](01-arquitetura.md), e o servidor que responde às chamadas, em [03-mock-server.md](03-mock-server.md).

> **Sobre a verificação:** o comportamento descrito aqui foi conferido nos testes automatizados (`gateway-list.spec.ts`, `gateway-form.spec.ts`, `app.spec.ts` e os specs dos services) e, para a API, com `curl` contra o mock. No Chrome (build final, com o Portal, o módulo e o mock rodando), foram vistos: a lista e o detalhe de gateway; o formulário de gateway (criar com provedor Kong e backend, editar preservando `plugin` e `configuracao`, salvar com `backendIds: []`, erro `400` do servidor por campo mantendo o que foi digitado); ativar, desativar e excluir; e os deep links `#/gateways/novo`, `#/gateways/{id}/editar` e o gateway inexistente, com o botão voltar do navegador. O que não está nessa lista não foi visto no navegador com o mock.

> **Premissa do mock:** os campos `plugin` e `configuracao` do gateway e o corpo de erro `400` com `errors[]` não existem no swagger. Todo o restante dos campos vem do swagger do mentor.

## Mapa das peças

```text
rota.ts                        lerRota / escreverRota: hash da URL <-> Tela (funções puras)
app.ts / app.html              a tela vem do hash da URL; os detalhes e os formulários são carregados com @defer
  ├── gateway-list             lista, ativar/desativar, excluir; pede "novo", "detalhes" e "editar"
  ├── gateway-detail           detalhe do gateway (ver 09)
  ├── backend-list / backend-detail / backend-form    (ver 09)
  └── gateway-form             cadastro e edição
        └── dynamic-config     campos do provedor (reaproveitado)

gateway.service.ts             GET, POST, PUT, DELETE e PATCH em /v1/gateways, mais os indicadores (versao, status, pipelines, pipeline/status, endpoints/contagem)
backend.service.ts             todas as rotas de /v1/backends (ver 09)
gateway.model.ts               tipos do swagger, mais plugin e configuracao (hipótese)
backend.model.ts               tipos do swagger
```

Quem decide a tela é sempre o `App`, a partir do hash da URL. Os componentes de tela avisam o pai por eventos de saída (`output`), sem navegar por conta própria; o `App` escreve o hash, e o evento `hashchange` troca a tela:

| Componente | Evento | Quando |
|---|---|---|
| `GatewayList` | `novo` | Clique em "Novo gateway" |
| `GatewayList` | `detalhes` (com o `id`) | Clique em "Detalhes" na linha |
| `GatewayList` | `editar` (com o `id`) | Clique em "Editar" na linha |
| `GatewayForm` | `voltar` | Salvar com sucesso, Cancelar ou Voltar |

Os eventos das demais telas estão em [09-detalhes-e-backends.md](09-detalhes-e-backends.md#mapa-das-peças).

### Rotas e deep link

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

- Abrir o módulo já com `#/gateways/2/editar` mostra o formulário de edição do gateway 2, sem passar pela lista. Hash vazio ou inválido (rota desconhecida, `id` não numérico, zero ou negativo) mostra a lista de gateways e **não altera a URL**.
- O botão voltar e avançar do navegador funciona, porque cada navegação cria uma entrada no histórico (conferido em teste com `history.back()` no jsdom, não no navegador).
- Se o hash mudar de `#/gateways/2/editar` para `#/gateways/3/editar` com o formulário aberto, o formulário é recriado e carrega o gateway 3 (sem isso ele continuaria mostrando o gateway 2).
- Detalhes, motivo do hash e limites: [01-arquitetura.md](01-arquitetura.md#navegação-pelo-hash-da-url-sem-roteador).

### Formulário em chunk separado

O `GatewayForm` está dentro de um `@defer` no `app.html`, como as outras três telas novas (detalhe de gateway, detalhe de backend e formulário de backend): o código dele (e o Material dos campos) fica em arquivos `chunk-*.js` baixados só ao abrir o formulário. Enquanto o arquivo vem, a tela mostra "Carregando formulário…" (`role="status"`); se ele não carregar, mostra uma mensagem de erro (`role="alert"`). Tamanhos e consequências para a publicação: [06-web-component.md](06-web-component.md#carregamento-sob-demanda-com-defer).

## Lista de gateways

Ao abrir, a tela pede `GET /v1/gateways` **uma vez** e mostra uma tabela paginada de 10 em 10. A lista completa fica em memória; o status é consultado só para os 10 gateways da página visível.

| Coluna | Origem |
|---|---|
| Nome | `nome` |
| Provedor | `plugin`, ou `—` quando o gateway não tem |
| Host:porta | `host:porta`; só um deles se faltar o outro; `—` se faltarem os dois |
| Situação | `Ativo` ou `Inativo`, conforme `ativo` |
| Status | `statusAgregado` de `GET /v1/gateways/{id}/status`, consultado para os gateways da página visível; `—` antes da resposta |
| Backends | Quantidade de itens em `backends` |
| Ações | Detalhes, Editar, Ativar ou Desativar, Excluir |

| Estado | O que a pessoa vê |
|---|---|
| Carregando | Barra de progresso |
| Erro | Mensagem e o botão "Tentar de novo" |
| Lista vazia | "Nenhum gateway cadastrado." |
| Pronto | A tabela, com a faixa de itens da página (por exemplo, "1–10 de 12") |

**Status agregado e atualização automática.** A coluna "Status" mostra o resultado de `GET /v1/gateways/{id}/status` (Operacional, Indisponível, Degradado ou Desconhecido). O status é atualizado automaticamente **a cada 30 s**, apenas para a página visível: com a aba oculta, o intervalo não faz pedidos e, quando a aba volta ao foco, a atualização acontece na hora. O botão "Atualizar status" força a mesma consulta. Trocar de página também consulta o status dos novos itens visíveis. Um gateway cujo status falha aparece como "Desconhecido", sem derrubar a lista.

As ações de linha:

- **Ativar e desativar** chamam `PATCH /v1/gateways/{id}/ativar` ou `/desativar`. A resposta traz o gateway atualizado, e só aquela linha é trocada na lista (não há nova leitura da lista inteira).
- **Excluir** pede confirmação com `window.confirm` (o diálogo nativo do navegador, escolhido para manter o projeto simples) e chama `DELETE /v1/gateways/{id}`. A API responde `200` com corpo vazio, e o `HttpClient` entrega `null`. A linha sai da lista.
- **Detalhes** só avisa o pai (`detalhes`), que abre `#/gateways/{id}` ([09-detalhes-e-backends.md](09-detalhes-e-backends.md#detalhe-do-gateway)). Fica sempre habilitado.
- Enquanto uma ação está em andamento, os três botões **daquela linha** (Editar, Ativar ou Desativar e Excluir) ficam desabilitados. O componente guarda os ids ocupados em um signal `idsOcupados` (uma lista), porque **vários gateways podem ter uma ação em andamento ao mesmo tempo**: ao terminar a ação de uma linha, só o id dela sai da lista, e as outras linhas continuam desabilitadas.
- Se a ação falhar, uma mensagem aparece acima da tabela ("Não foi possível alterar o gateway." ou "Não foi possível excluir o gateway."), e a lista continua como estava.

## Lista de backends

A lista de backends (paginada, com Novo backend, Detalhes, Editar e Excluir) está em [09-detalhes-e-backends.md](09-detalhes-e-backends.md#lista-de-backends). Neste documento, ela só importa como **origem do seletor de backends** do formulário de gateway (próxima seção).

## Formulário de gateway

O mesmo componente (`GatewayForm`) serve ao cadastro e à edição. O `App` passa o `id` do gateway a editar, ou `null` para um gateway novo (título "Novo gateway" ou "Editar gateway").

### Carregamento

| Momento | Chamadas |
|---|---|
| Abrir o formulário | `GET /v1/backends?page=0&size=100` (para o seletor de backends) |
| Abrir para editar | Além da anterior, `GET /v1/gateways/{id}`; a tela mostra uma barra de progresso até a resposta, e os campos são preenchidos com o gateway recebido |
| `DynamicConfig` aparecer | `GET /plugins` e, ao escolher ou carregar um provedor, `GET /plugins/{id}/attributes` |

**Backends vinculados na edição.** O swagger do mentor não traz `backendIds` na resposta do gateway, só `backends[]` (objetos com `id`, `descricao`, `status` e `baseUrl`); o mock devolve os dois. Por isso a edição preenche o seletor com `gateway.backendIds ?? gateway.backends?.map(({ id }) => id) ?? []`: usa `backendIds` se existir, senão os `id` de `backends`, senão uma lista vazia. O teste "sem backendIds na resposta (como no swagger)" cobre esse caminho.

Se o gateway não carregar, a tela mostra "Não foi possível carregar o gateway." com "Voltar" e "Tentar de novo". Se os backends não carregarem, um aviso aparece, e o resto do formulário continua utilizável.

### Campos comuns e validações

As restrições são copiadas do swagger (`GatewayCreateDTO`) e conferidas de novo, para os mesmos campos, pelo mock.

| Campo | Rótulo na tela | Validação no formulário |
|---|---|---|
| `nome` | Nome | Obrigatório, até 100 caracteres |
| `contextPath` | Context path | Obrigatório, até 150 caracteres |
| `enderecoIp` | Endereço IP | IPv4 válido (regex do swagger); vazio é aceito |
| `porta` | Porta | Exatamente 4 caracteres; vazio é aceito |
| `host` | Host | Até 150 caracteres |
| `gitlabId` | ID no GitLab | Número inteiro |
| `tentativasRetentativa` | Tentativas de retentativa | Inteiro de 0 a 10 |
| `rateLimit` | Rate limit | Inteiro de 1 a 10000 |
| `descricao` | Descrição | Até 255 caracteres |
| `urlMetricas`, `urlInterna`, `urlExterna` | URL de métricas, URL interna, URL externa | Até 255 caracteres |
| `tags` | Tags (separadas por vírgula) | Cada tag com até 100 caracteres |
| `backendIds` | Backends (seleção múltipla) | Opcional na tela: pode ficar vazio. É sempre enviado, como lista (`[]` se nenhum for escolhido) |
| `ativo` | Ativo | Caixa de seleção, marcada em um gateway novo |

Observações:

- No swagger, só `nome`, `contextPath` e `backendIds` são obrigatórios, e só no `POST`. O formulário exige `nome` e `contextPath` **também na edição**, porque um gateway sem nome ou sem context path não faz sentido. O `backendIds` é obrigatório no swagger como **propriedade** (o campo precisa estar no corpo do `POST`), não como lista com itens: o formulário sempre o envia, e `[]` é válido. Isso é coerente com o swagger e com o mock, e o gateway 3 da semente (sem backends) pode ser editado e salvo.
- Campo vazio com `minLength`/`pattern` passa: os validadores do Angular ignoram valor vazio. Por isso `porta` e `enderecoIp` vazios são válidos, mas **não são enviados** (o contrato não aceita IP nem porta vazios).
- Cada campo mostra a mensagem de erro em português (`mensagemDe`) depois de ser tocado, e "Salvar" marca todos como tocados quando há erro.
- **Tags como texto:** a pessoa digita `pagamento, producao`; o formulário separa por vírgula, remove espaços e descarta itens vazios. É uma escolha de simplicidade: evita um componente de chips, e o swagger só exige uma lista de textos de até 100 caracteres.
- **Backends:** o seletor lista só os **100 primeiros** backends (`size=100`). É o bastante para o projeto; com mais de 100, os demais não podem ser vinculados pela tela.

### O que é enviado

O corpo do `POST` (ou do `PUT`) é montado por `montarDados`:

```json
{
  "nome": "Gateway Pagamentos",
  "contextPath": "/pagamentos",
  "backendIds": [1, 2],
  "ativo": true,
  "tags": ["pagamento", "producao"],
  "porta": "8080",
  "plugin": "kong",
  "configuracao": { "endpoint": "https://kong-admin.empresa.com", "environment": "production" }
}
```

(Exemplo reduzido; os demais campos comuns seguem a tabela acima.)

| Regra | Efeito |
|---|---|
| Campo opcional vazio | Não vai no corpo (o JSON ignora `undefined`) |
| Texto opcional vazio **na edição** | Vai vazio, para a pessoa poder apagar o valor |
| `enderecoIp`, `porta`, `gitlabId`, `tentativasRetentativa`, `rateLimit` vazios | Nunca vão no corpo, nem na edição |
| `tags` | Sempre vai (lista vazia se não houver tags) |

A última linha tem uma consequência: como o `PUT` do mock faz merge raso e esses cinco campos não vão quando vazios, **apagar o valor deles na edição não tem efeito**: o valor guardado continua. É um limite conhecido, não uma regra do swagger.

### Os campos do provedor: o `DynamicConfig` reaproveitado

O formulário não conhece Kong nem 3scale. Ele embute o `DynamicConfig`, o mesmo componente da primeira versão do projeto, que mostra a lista de provedores e desenha os campos conforme os metadados. Os textos visíveis dele dizem **"provedor"** ("Provedores disponíveis", "Selecione um provedor para configurar"), e os provedores aparecem como botões, com `aria-pressed` no que está selecionado.

**Níveis de título.** Para a hierarquia de títulos fazer sentido quando o `DynamicConfig` está dentro do formulário, cada nível tem o seu: o `h1` é do `App` ("API Center"), o `h2` é de cada tela (as listas, os detalhes e os formulários, como "Novo gateway" ou "Editar gateway"), e os títulos internos do `DynamicConfig` são `h3` ("Configuração", "Provedores disponíveis" e "Configuração: <provedor>"). O `dynamic-config.spec.ts` confere que o componente não tem `h1` nem `h2`. Para servir à edição, o componente ganhou três entradas (`input`), todas opcionais:

| Entrada | Padrão | Função |
|---|---|---|
| `pluginInicial` | `null` | `id` do provedor a selecionar assim que a lista de provedores chegar |
| `valoresIniciais` | `{}` | Valores já gravados: cada campo usa `valoresIniciais[nome]` e, se não houver, o `default` do metadado |
| `bloqueado` | `false` | Desabilita a escolha de outro provedor (trocar de provedor em um gateway existente está fora de escopo, ADR-GW-03) |

Sem as entradas, o componente se comporta como antes: nada escolhido, e os campos com o valor padrão.

| Modo | Como o formulário usa o `DynamicConfig` |
|---|---|
| Cadastro | `<app-dynamic-config />`, sem entradas. A pessoa escolhe um provedor, ou nenhum |
| Edição, gateway com `plugin` | `pluginInicial` = `plugin` do gateway, `valoresIniciais` = `configuracao`, `bloqueado` = `true` |
| Edição, gateway sem `plugin` | O `DynamicConfig` não aparece; a tela mostra "Este gateway não tem provedor configurado." |

**Por que sem provedor na edição.** O mock recusa (`400`) atribuir um `plugin` a um gateway que não tinha, com a mensagem "Este gateway não tem provedor; atribuir um provedor depois do cadastro não é suportado", então a edição não oferece essa escolha.

### Como o pai lê o provedor: `viewChild`

O provedor escolhido e os valores dos campos pertencem ao `DynamicConfig`. O `GatewayForm` os lê **na hora de salvar**, direto do componente filho, por `viewChild(DynamicConfig)`, em vez de ouvir eventos a cada mudança:

| O que o pai lê | Para quê |
|---|---|
| `selectedPlugin()` | Saber qual provedor foi escolhido (e o `id` a enviar como `plugin`) |
| `pronto()` | Saber se os campos do provedor já carregaram |
| `form()` | Validar e ler os valores (`getRawValue()` vira `configuracao`) |
| `provedorIndisponivel()` | Saber se, no modo bloqueado, o provedor pedido não pôde ser mostrado |

A vantagem é não haver cópia do estado nem protocolo de eventos entre os dois. O custo é um acoplamento: o pai conhece a API pública do filho (por isso `selectedPlugin` e `form` são públicos). O `pronto()` não olha `form().valid`, porque a validade de um formulário não é um signal e o `computed` não reagiria; o pai confere `form().invalid` no momento de salvar.

### Regra do gateway sem provedor

`lerProvedor()` decide o que vai no corpo, nesta ordem:

| Situação | O que acontece |
|---|---|
| Nenhum provedor escolhido (cadastro), ou gateway sem provedor (edição) | Devolve `{}`: o corpo vai **sem** `plugin` e sem `configuracao`. O gateway é salvo só com os campos comuns |
| Edição com provedor indisponível (lista de provedores falhou, o provedor não está na lista ou os campos dele não carregaram) | Devolve `{}` e mostra o aviso "Não foi possível carregar o provedor... a configuração do provedor não será alterada". Sem `plugin` no `PUT`, o mock mantém o que já estava guardado |
| Provedor escolhido, mas os campos ainda estão carregando | Não envia; mostra "Os campos do provedor ainda não carregaram. Aguarde ou tente escolher de novo." |
| Provedor com campos inválidos | Não envia; marca os campos e mostra "Corrija os campos de configuração do provedor." |
| Provedor com campos prontos | Devolve `{ plugin, configuracao }` |

O atributo de tipo desconhecido (nem `url`, nem `select`) aparece como aviso no lugar do campo; o valor padrão dele continua na `configuracao` enviada, e o mock aceita qualquer texto nesse caso.

### Tratamento de erros ao salvar

Ao clicar em "Salvar":

```text
1. Se já está enviando, ignora o clique
2. Limpa o erro anterior
3. Formulário comum inválido? Marca os campos como tocados e para
4. lerProvedor(): se não puder enviar ainda, mostra a mensagem e para
5. Monta o corpo e chama POST (cadastro) ou PUT (edição)
6. Sucesso: emite "voltar" (o App troca para a lista)
7. Erro: mostra o bloco de erro e libera o botão
```

| Resposta | O que a tela mostra |
|---|---|
| `400` com corpo `{ message, errors[] }` | A `message` (ou "Os dados enviados são inválidos.") e, abaixo, uma lista `campo: mensagem` para cada item de `errors` |
| Qualquer outro erro (rede, `404`, `500`) | "Não foi possível salvar o gateway. Tente de novo." |

O que a pessoa digitou **permanece** no formulário depois de um erro. Em caso de sucesso, o botão continua desabilitado até o `App` trocar de tela, o que evita um segundo envio.

O sucesso do `POST` é `200`: o swagger não usa `201`, e o mock segue o swagger.

> **Premissa do mock:** o formato `errors: [{ campo, mensagem }]`. O swagger não define o corpo de erro. Se a API real devolver outro formato, só `descreverFalha` (em `gateway-form.ts`) precisa mudar.

### Por que o "Salvar" é `type="button"` e fica fora dos dois `<form>`

A tela tem **dois** formulários irmãos:

```text
<section class="gateway-form">
  <form [formGroup]="form">                campos comuns
  </form>
  <app-dynamic-config>                     tem o próprio <form>, com os campos do provedor
  </app-dynamic-config>
  <div class="gateway-form__actions">
    <button type="button" (click)="salvar()">Salvar</button>
  </div>
</section>
```

- O `DynamicConfig` tem o próprio `<form>`, e **formulários aninhados não são válidos em HTML**. Por isso ele fica fora do `<form>` dos campos comuns, como irmão.
- Um botão `submit` só pode pertencer a **um** `<form>`. Como a gravação precisa dos dois formulários ao mesmo tempo, o botão fica fora de ambos.
- Com `type="button"`, o clique não dispara envio nativo. Toda a regra (validar os dois, montar o corpo, chamar a API) passa por `salvar()`, que lê o formulário comum e, por `viewChild`, o do provedor.

O custo é que o botão não é um `submit` de verdade: nenhum evento `submit` do formulário aciona o salvamento, só o clique no botão (é assim que os testes o acionam).

## Testes

| Arquivo | O que protege |
|---|---|
| `gateway-list.spec.ts` | Colunas, estados, ativar/desativar, ações em linhas diferentes ao mesmo tempo, exclusão com confirmação, erro de ação |
| `gateway-form.spec.ts` | Cada validação, o corpo do `POST` e do `PUT` (inclusive `backendIds: []` e a edição do gateway 3 da semente), preenchimento dos backends sem `backendIds` na resposta, provedor bloqueado, gateway sem provedor, provedor indisponível, erro `400` com `errors[]`, erro genérico, envio duplo |
| `backend.service.spec.ts` | Parâmetros da URL da listagem (usada pelo seletor de backends) e as demais rotas de backend |
| `gateway.service.spec.ts` | Método, URL e corpo de cada chamada |
| `dynamic-config.spec.ts` | Lista de provedores, campos por tipo, `aria-pressed`, títulos `h3`, o termo "provedor", e as entradas `pluginInicial`, `valoresIniciais` e `bloqueado` |
| `app.spec.ts` | Menu, abrir e fechar o formulário (já com o `@defer`), o hash atualizado em cada botão, deep link dos 8 formatos, hash inválido, `hashchange`, botão voltar (`history.back()`), troca do `id` no hash, gateway inexistente, foco no título e remoção do listener ao destruir |
| `rota.spec.ts` | `lerRota` (formatos válidos, vazio, rota desconhecida, ids inválidos) e `escreverRota`, inversas entre si |

Os testes das telas de detalhe, do formulário de backend, da lista de backends e da auditoria estão em [09-detalhes-e-backends.md](09-detalhes-e-backends.md#testes). `npx ng test --watch=false` roda, no total, **294 testes em 17 arquivos** (confirmado na última execução). Nos testes do `App`, o jsdom dispara `hashchange` de forma assíncrona, então os testes esperam o evento, e o hash é zerado antes e depois de cada teste para não vazar estado.

Os testes simulam a API com `HttpTestingController`. Eles **não** substituem olhar a tela no navegador (veja [05-tela.md](05-tela.md), o caso do `[activated]`).

## Limites conhecidos

| Limite | Detalhe |
|---|---|
| Hash compartilhado com a Shell | Os formatos de rota (`#/gateways/...`) podem colidir com outro módulo que roteie por hash; o projeto tem um só ([01-arquitetura.md](01-arquitetura.md#navegação-pelo-hash-da-url-sem-roteador)) |
| Hash inválido não é corrigido | Mostra a lista de gateways, mas a URL continua com o hash inválido |
| Formulário em chunk separado | A publicação precisa servir os `chunk-*.js` ([06-web-component.md](06-web-component.md#carregamento-sob-demanda-com-defer)) |
| Apagar IP, porta e números na edição | Não surte efeito (veja "O que é enviado") |
| Só 100 backends no seletor | `size=100`, sem paginação no seletor |
| Tags como texto separado por vírgula | Sem chips |
| Sem troca de provedor na edição | Fora de escopo (ADR-GW-03) |
| Exclusão por `window.confirm` | Diálogo nativo, não um componente próprio |
| `plugin`, `configuracao` e `errors[]` | Premissas do mock, que não existem no swagger |
| `backendIds: []` | Aceito pelo formulário e pelo mock, como no swagger (obrigatório como propriedade, não como lista com itens) |
| Mock e `null` | O mock rejeita `null` em campo opcional (`400`, "Deve ser texto"); a API real pode divergir |
| Mock e `ativo` | O mock não aplica default a `ativo`: um `POST` sem o campo guarda o gateway sem ele, e a lista mostra "Inativo". O formulário sempre envia `ativo` |

## Glossário

- **Provedor:** tipo de gateway do catálogo (Kong, 3scale), com um esquema de atributos. No código e na API aparece como `plugin`.
- **Gateway cadastrado:** instância de um provedor, com campos comuns e o bloco `configuracao`.
- **`input` e `output`:** entradas e eventos de saída de um componente Angular. O pai passa valores por `input` e escuta eventos de `output`.
- **`viewChild`:** forma de o componente pai obter uma referência a um componente filho do próprio template.
- **`computed`:** signal derivado, recalculado quando os signals de que depende mudam.
- **Merge raso:** combinar objetos substituindo cada campo inteiro (usado no `PUT` do mock).
- **Formulário aninhado:** um `<form>` dentro de outro, o que o HTML não permite.
- **Deep link:** endereço que abre direto uma tela específica, como a edição de um gateway.
