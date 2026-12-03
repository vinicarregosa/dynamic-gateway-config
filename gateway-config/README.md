# gateway-config

Micro-frontend Angular do componente Gateway do API Center. Tem a lista e o detalhe de gateways, o formulário de gateway (com campos do provedor desenhados a partir de metadados), a lista, o detalhe (com indicadores, verificar e executar pipeline) e o formulário de backends, e o histórico de auditoria sob demanda. Ele se expõe como o Web Component `<gateway-config>`.

Gerado com [Angular CLI](https://github.com/angular/angular-cli) 21.

## Comandos

```bash
npm install
npm start                      # servidor de desenvolvimento em http://localhost:4202
npm run build                  # build de produção em dist/gateway-config/browser/
npx ng test --watch=false      # testes unitários, uma execução
```

A página `http://localhost:4202` mostra a tela sozinha, com a tag `<gateway-config>` em `src/index.html`. Para ver a tela dentro do Portal, consulte o [README da raiz](../README.md). A tela precisa da API: em desenvolvimento, suba o `mock-server/` (`node server.mjs`, porta 3001). Para apontar para outra API que responda o mesmo contrato, mude o `apiUrl` do `config.json` (seção abaixo).

Os detalhes e os formulários (de gateway e de backend) são carregados com `@defer`, cada um em um arquivo separado, e o histórico de auditoria, só depois do clique em "Ver histórico". No último `npm run build`: `main.js` com 31,97 kB e inicial total de 312,88 kB, abaixo do aviso de 500 kB do `angular.json` (sem aviso de budget). Chunks sob demanda: `gateway-form` 79,07 kB, `backend-detail` 13,82 kB, `gateway-detail` 10,91 kB, `backend-form` 10,09 kB e `auditoria-historico` 3,45 kB, mais chunks compartilhados do Material (104,74, 95,25 e 1,75 kB). Antes do `@defer`, o `main.js` tinha 567,4 kB. Ao publicar, o servidor precisa servir também os `chunk-*.js`, da mesma pasta do `main.js`. Detalhes em [docs/06-web-component.md](../docs/06-web-component.md#carregamento-sob-demanda-com-defer).

`npx ng test --watch=false` roda **288 testes em 17 arquivos** (Vitest): os services (plugins, gateways, backends e auditoria), as listas, os detalhes, os formulários, o `DynamicConfig`, o `app-indicador`, as classes `Carga` e `Acao`, o histórico de auditoria, a casca (`App`, com o hash, o deep link e o foco no título), as rotas (`rota.spec.ts`) e o `loadConfig` (`config.spec.ts`, 13 testes). Eles simulam a API; não abrem o navegador nem substituem conferir a tela nele. No Chrome, com Portal, módulo e mock, foi visto o que a lista de [docs/09-detalhes-e-backends.md](../docs/09-detalhes-e-backends.md) registra.

## Configuração: `config.json`

O endereço da API não fica no código. Antes de iniciar o Angular, o `main.ts` chama `loadConfig` (em `src/app/config.ts`), que lê o arquivo `config.json` que fica **ao lado do `main.js`** (fonte: `public/config.json`; o build o copia para `dist/gateway-config/browser/config.json`):

```json
{"apiUrl":"http://localhost:3001"}
```

- **O arquivo é obrigatório.** Não existe endereço padrão em produção.
- **Quem opera o ambiente o edita** no servidor que serve os arquivos (por exemplo, o Nginx), sem recompilar. Cada ambiente tem o seu `apiUrl`.
- **O `apiUrl` é validado.** Precisa ser um texto não vazio, com protocolo `http://` ou `https://`. As barras finais são removidas (`http://localhost:3001/` vira `http://localhost:3001`), porque os services montam `${apiUrl}/v1/...`.
- **Se faltar, falhar ao carregar ou for inválido** (resposta que não é `2xx`, JSON sem `apiUrl`, `apiUrl` vazio, sem protocolo ou com outro protocolo, como `ftp://`), o `main.ts` escreve um `console.error` explicando o problema e **não registra** a tag `<gateway-config>`. A tela não aparece, em vez de usar um endereço errado em silêncio. Dentro do Portal, é o Portal que avisa a pessoa: depois de 5 s sem o registro da tag, ele mostra uma mensagem de erro ([portal/README.md](../portal/README.md)).
- **O `loadConfig` saiu do `main.ts`** e vive em `src/app/config.ts`, que exporta `loadConfig` e o tipo `AppConfig` e **não tem efeito colateral ao ser importado**. Por isso `config.spec.ts` o testa sozinho, sem registrar tag.
- O arquivo é buscado com `fetch(new URL('config.json', import.meta.url), { cache: 'no-cache' })`, ou seja, relativo ao `main.js`. Por isso funciona também dentro do Portal, que está em outra origem. `cache: 'no-cache'` faz o navegador conferir com o servidor antes de reaproveitar uma cópia guardada do `config.json`. Como a página (Portal) e o arquivo estão em origens diferentes, o servidor que entrega o `config.json` precisa enviar o cabeçalho CORS `Access-Control-Allow-Origin`, como já é necessário para o `main.js`.
- **Cabeçalhos de cache em produção.** O `main.js` também tem nome fixo (`outputHashing: "none"`), e quem o carrega é o navegador, sem o `no-cache` do código: para ele, o Nginx deve enviar `Cache-Control: no-cache`. Essa configuração não existe neste repositório.
- No Angular, o valor chega aos services (`PluginService`, `GatewayService`, `BackendService`, `AuditoriaService`) pelo token `API_URL` (`src/app/api-url.ts`). Nos testes, o token tem o valor padrão `http://localhost:3001`.

Em desenvolvimento, o `mock-server/` oferece a API em `http://localhost:3001`, o valor do `config.json` do repositório. Para trocar de API, edite o `apiUrl` e recarregue a página (o arquivo é lido na inicialização; não é preciso recompilar).

## Estrutura

```text
src/
├── main.ts                                   chama o loadConfig e registra o Custom Element <gateway-config>
├── index.html                                página para rodar a tela sozinha (lang="pt-BR")
└── app/
    ├── api-url.ts                            token API_URL (endereço da API)
    ├── config.ts / config.spec.ts            loadConfig e AppConfig: lê e valida o config.json
    ├── app.ts / app.html                     casca: tema, Shadow DOM, menu; a tela vem do hash da URL (sem roteador); detalhes e formulários em @defer
    ├── rota.ts                               lerRota / escreverRota: hash da URL <-> Tela (funções puras, 8 formatos)
    ├── foco-no-titulo.ts                     PedidoDeFoco e appFocoNoTitulo: foco no h2 ao trocar de tela
    ├── app.config.ts                         providers globais (HttpClient)
    └── features/
        ├── carga.ts                          classes Carga<T> (indicador) e Acao<T> (botão)
        ├── indicador/                        app-indicador: a caixa de um indicador (carregando, erro, pronto)
        ├── auditoria.model.ts / auditoria.service.ts   GET /v1/auditoria/gateways|backends/{id}
        ├── pipeline.model.ts                 GitLabPipelineDTO (gateway e backend)
        ├── auditoria/
        │   └── auditoria-historico.ts / .html / .css   histórico, carregado com @defer (on interaction)
        ├── dynamic-config/                   campos do provedor, desenhados a partir dos metadados (reaproveitado no formulário)
        │   ├── dynamic-config.ts / .html / .css
        │   ├── plugin.model.ts               tipos Plugin e PluginAttribute
        │   └── plugin.service.ts             GET /plugins e /plugins/{id}/attributes
        ├── gateways/
        │   ├── gateway-list.ts / .html / .css    lista, detalhes, ativar, desativar e excluir
        │   ├── gateway-detail.ts / .html / .css  detalhe: dados, status, versão, contagem, pipelines
        │   ├── gateway-form.ts / .html / .css    cadastro e edição
        │   ├── gateway.model.ts                  tipos do swagger, mais plugin e configuracao (hipótese)
        │   └── gateway.service.ts                chamadas a /v1/gateways
        └── backends/
            ├── backend-list.ts / .html / .css    lista paginada, novo, detalhes, editar e excluir
            ├── backend-detail.ts / .html / .css  detalhe: indicadores, verificar, validar versão, executar pipeline
            ├── backend-form.ts / .html / .css    cadastro e edição
            ├── backend.model.ts
            └── backend.service.ts                chamadas a /v1/backends
```

`plugin` e `configuracao` no cadastro do gateway, e o corpo de erro `400` com `errors[]`, são **hipóteses a validar com a equipe da API** (funcionam no mock; a API real da equipe ainda não os define). O formato da auditoria e os valores de status de pipeline também são hipóteses. As telas estão explicadas em [docs/08-gateways-e-formulario.md](../docs/08-gateways-e-formulario.md) e [docs/09-detalhes-e-backends.md](../docs/09-detalhes-e-backends.md).

O build gera `main.js` sem hash no nome (`outputHashing: "none"`), para que o Portal tenha um endereço estável. Os `chunk-*.js` (código dividido pelo `@defer`) **têm** hash no nome, mesmo com essa opção, e mudam a cada build. Os detalhes estão em [docs/06-web-component.md](../docs/06-web-component.md).

## Rotas (hash da URL)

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

Hash vazio ou inválido mostra a lista de gateways, sem alterar a URL. O hash é compartilhado com a Shell: outro módulo que roteie por hash pode colidir (a POC tem um só). Explicação completa em [docs/01-arquitetura.md](../docs/01-arquitetura.md#navegação-pelo-hash-da-url-sem-roteador).
