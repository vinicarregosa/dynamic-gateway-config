# A tela como uma tag HTML

Este documento explica como o Angular virou a tag `<gateway-config>`. Cobre `gateway-config/src/main.ts`, `src/app/config.ts`, `app.ts`, `app.css`, `styles.css`, `index.html` e o `angular.json`.

## O problema

Em uma aplicação Angular comum, o framework é dono da página inteira: `bootstrapApplication` procura `<app-root>` no HTML e desenha a aplicação ali. Um micro-frontend não pode funcionar assim, porque a página pertence ao Portal.

É necessário um contrato mínimo entre os dois. A solução é um padrão do próprio navegador: **qualquer página que tenha a tag e baixe o script recebe a tela**, sem saber que ela foi feita em Angular.

```text
Portal sabe:                 Portal não sabe:
- o nome da tag              - que a tela é em Angular
- o endereço do main.js      - quais componentes existem
                             - como a tela chama a API
```

## O que o navegador oferece

"Web Components" é o nome de um conjunto de recursos nativos do navegador, sem biblioteca. Dois deles importam aqui:

| Recurso | Para que serve |
|---|---|
| **Custom Elements** | Criar tags próprias, como `<gateway-config>` |
| **Shadow DOM** | Isolar o HTML e o CSS de um elemento |

### Custom Element sem Angular

Este exemplo mostra o mecanismo puro:

```js
class SaudacaoCartao extends HTMLElement {
  // Roda quando a tag entra na página.
  connectedCallback() {
    this.textContent = 'Olá!';
  }

  // Roda quando a tag sai da página.
  disconnectedCallback() {
    console.log('Removida');
  }
}

customElements.define('saudacao-cartao', SaudacaoCartao);
```

```html
<saudacao-cartao></saudacao-cartao>
```

| Método | Quando roda |
|---|---|
| `connectedCallback` | A tag entrou na página |
| `disconnectedCallback` | A tag saiu da página |
| `attributeChangedCallback` | Um atributo observado mudou |

Três regras do navegador:

- **O nome precisa ter hífen:** `gateway-config` é válido; `gatewayconfig` não é. Isso evita conflito com tags futuras do HTML.
- **Uma tag só pode ser registrada uma vez:** registrar de novo gera um erro.
- **Não dá para remover um registro:** ele dura até a página recarregar.

Por isso, cada equipe precisa de um nome de tag único. Se duas equipes usarem o mesmo nome, a segunda falha ao registrar.

### Upgrade

O navegador aceita tags que ainda não conhece. Elas ficam vazias até a definição chegar:

```text
1. O Portal cria <gateway-config>      a tag existe, mas está vazia
2. O main.js é baixado             ainda vazia
3. customElements.define(...)      o navegador acha a tag na página
4. connectedCallback roda          o Angular desenha a tela
```

Isso se chama **upgrade**, e é o motivo de o Portal poder criar a tag antes de baixar o script.

## O que o `@angular/elements` faz

Ele cria uma classe de Custom Element que dirige um componente Angular. O comportamento abaixo foi conferido no código-fonte do pacote:

| Evento da tag | O que o Angular faz |
|---|---|
| Entrou na página | Cria o componente, se ainda não existir |
| Saiu da página | Agenda a destruição para 10 ms depois |
| Voltou em menos de 10 ms | Cancela a destruição e mantém o componente |
| Atributo mudou | Atualiza o `input` correspondente |
| `output` emitiu | Dispara um `CustomEvent` na tag |

O atraso de 10 ms existe porque mover um elemento no HTML equivale a remover e adicionar. Sem ele, uma simples mudança de posição destruiria a tela.

Os nomes viram `kebab-case`: um `input` chamado `projectId` vira o atributo `project-id`. O micro-frontend ainda não usa `input` nem `output`, mas é assim que micro-frontends conversam com a Shell.

**Limite importante:** atributos HTML são sempre texto. Objetos e listas precisam ser passados por propriedade JavaScript, não por atributo.

## `config.ts` e `main.ts` comentados

A leitura do `config.json` mora em `src/app/config.ts`, que exporta `loadConfig` e o tipo `AppConfig`. O arquivo não tem efeito colateral ao ser importado (não registra tag nem inicia o Angular), por isso os testes de `config.spec.ts` (13 testes) o importam sozinho. O `loadConfig` **saiu do `main.ts`**: o `main.ts` apenas o chama.

```ts
export interface AppConfig {
  apiUrl: string;
}

// Lê o config.json que fica ao lado do main.js.
// new URL(..., import.meta.url) resolve contra o endereço deste script (:4202),
// e não contra o da página que o carregou (o Portal, em :3000).
// `no-cache` faz o navegador conferir com o servidor, para não usar um config.json velho.
export async function loadConfig(): Promise<AppConfig> {
  const response = await fetch(new URL('config.json', import.meta.url), { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const config = await response.json();
  const apiUrl: unknown = config?.apiUrl;
  if (typeof apiUrl !== 'string' || apiUrl === '') {
    throw new Error('o campo "apiUrl" está ausente ou vazio');
  }

  // `new URL` lança erro se o texto não for um endereço; depois só aceitamos http e https.
  let protocolo: string;
  try {
    protocolo = new URL(apiUrl).protocol;
  } catch {
    throw new Error('o campo "apiUrl" não é um endereço válido');
  }
  if (protocolo !== 'http:' && protocolo !== 'https:') {
    throw new Error('o campo "apiUrl" deve começar com http:// ou https://');
  }

  // Os serviços montam `${apiUrl}/v1/...`: uma barra no final geraria "//" no caminho.
  return { apiUrl: apiUrl.replace(/\/+$/, '') };
}
```

| Regra do `loadConfig` | Resultado |
|---|---|
| Resposta HTTP que não é `2xx` | Erro `HTTP <status>` |
| JSON sem `apiUrl`, `apiUrl` que não é texto ou texto vazio | Erro |
| `apiUrl` que não é um endereço (`localhost`) ou que não usa `http://` nem `https://` (`ftp://...`, `/v1`) | Erro |
| `apiUrl` válido, com barras no fim (`http://localhost:3001/`) | Devolve o endereço **sem** as barras finais |
| Pedido do arquivo | `fetch(new URL('config.json', import.meta.url), { cache: 'no-cache' })` |

```ts
import { createCustomElement } from '@angular/elements';
import { createApplication } from '@angular/platform-browser';

import { API_URL } from './app/api-url';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { AppConfig, loadConfig } from './app/config';

// O nome da tag fica em um único lugar.
const TAG_NAME = 'gateway-config';

async function defineElement(): Promise<void> {
  // Evita o erro de registrar duas vezes, se o script rodar de novo.
  if (customElements.get(TAG_NAME)) {
    return;
  }

  // Sem config.json válido não há endereço da API: não registra a tag.
  let config: AppConfig;
  try {
    config = await loadConfig();
  } catch (error) {
    console.error(`[${TAG_NAME}] Não foi possível carregar o config.json (ao lado do main.js). A tag não foi registrada.`, error);
    return;
  }

  // Inicia o Angular sem desenhar nada e aplica o appConfig (HttpClient etc.),
  // mais o endereço da API lido do config.json.
  const app = await createApplication({
    ...appConfig,
    providers: [...appConfig.providers, { provide: API_URL, useValue: config.apiUrl }],
  });

  // Cria a classe do Custom Element. O injector é a "caixa de dependências"
  // de onde a tela vai tirar o HttpClient e o PluginService.
  const element = createCustomElement(App, { injector: app.injector });

  // Ensina a tag ao navegador. As tags já existentes recebem o upgrade.
  customElements.define(TAG_NAME, element);
}

// A função é assíncrona, então uma falha só aparece neste catch.
defineElement().catch((error) => console.error(error));
```

**Se o `config.json` falhar, a tag não é registrada.** O `main.ts` escreve um `console.error` e sai, sem iniciar o Angular. A tag `<gateway-config>` continua na página, sem definição e vazia. Dentro do Portal, quem avisa a pessoa é o próprio Portal, que espera a tag por até 5 s e mostra uma mensagem de erro se ela não aparecer ([07-portal.md](07-portal.md)). Abrindo `http://localhost:4202` direto, não há Portal: o aviso fica só no console.

| | `bootstrapApplication` | `createApplication` |
|---|---|---|
| Inicia o Angular | Sim | Sim |
| Desenha um componente | Sim, na tag do `selector` | Não |
| Quem define o momento de desenhar | O próprio Angular | O Custom Element |
| Uso típico | Aplicação dona da página | Micro-frontend |

**Por que `App`, e não `DynamicConfig`?** O `App` é a casca do micro-frontend: traz o tema, a Shadow DOM, o menu e a escolha da tela pelo hash da URL (sem roteador, porque a página pertence ao Portal; veja [01-arquitetura.md](01-arquitetura.md#navegação-pelo-hash-da-url-sem-roteador)). Assim, as features (listas, detalhes e formulários de gateway e de backend, e o `DynamicConfig`) continuam sendo componentes comuns, que não sabem que estão dentro de um Web Component.

O `selector: 'app-root'` do `App` deixou de ser usado para localizar a tag. Quem manda agora é o `TAG_NAME`, e a tela roda dentro de `<gateway-config>`.

## Shadow DOM

A Shadow DOM cria uma árvore de HTML separada, presa a um elemento:

```text
<gateway-config>                    elemento normal, visível para a página
  #shadow-root (open)           fronteira
    <app-gateway-list> (ou outra tela)   só alcançável pela shadowRoot
```

`open` significa que o JavaScript de fora ainda pode entrar, por `elemento.shadowRoot`. A fronteira protege contra acidentes, não é um mecanismo de segurança.

### As três opções de encapsulamento do Angular

| Modo | Como funciona | Quem vaza |
|---|---|---|
| `Emulated` (padrão) | Angular adiciona atributos como `_ngcontent-abc` aos seletores | O CSS global ainda entra |
| `ShadowDom` | Usa a Shadow DOM real do navegador | Quase nada: só o que atravessa a fronteira |
| `None` | Nenhum isolamento | Tudo, para os dois lados |

O `App` usa `ViewEncapsulation.ShadowDom`.

### O que foi testado

Uma regra invasora foi colocada no Portal: `h1 { color: red !important }`.

| Modo | Cor do título | Resultado |
|---|---|---|
| `Emulated` | Vermelha | O CSS do Portal atingiu a tela |
| `ShadowDom` | Preta | O CSS do Portal foi barrado |

### O que atravessa a fronteira

A Shadow DOM não isola tudo. Esse é um ponto frequente em entrevistas e revisões de código:

| Atravessa | Exemplo |
|---|---|
| Propriedades herdadas | `color` e `font-family` do `body` chegam a quem não define o próprio valor |
| Variáveis CSS | Um `--cor` definido fora pode ser lido dentro |
| Eventos com `composed: true` | Um clique sobe até o `document` |

Um clique dentro da tela chega ao Portal, mas o `event.target` aparece como `<gateway-config>`. Esse ajuste se chama **retargeting**: quem está fora não enxerga o interior.

É por isso que o `app.css` define `color` e `font` no `:host`: a tela não fica dependendo do que o Portal herdar.

Também é por isso que `document.querySelector('h1')` não acha o título. Um teste precisa usar `shadowRoot.querySelector('h1')`.

## Por que o tema fica no componente

O tema do Angular Material é um conjunto de variáveis CSS, como `--mat-sys-surface`. Declaradas no `html`, por um arquivo global de estilos, elas quebrariam no Portal:

```text
Portal baixa:     main.js
Portal não baixa: styles.css, onde o tema ficaria
```

Sem as variáveis, a tela ficaria sem cores. Com o tema no `:host`, as variáveis nascem na própria tag, e o `main.js` leva toda a aparência.

```css
:host {
  display: block;                              /* tags próprias nascem inline */
  color-scheme: light;                         /* resolve as cores claras do tema */
  background-color: var(--mat-sys-surface);
  color: var(--mat-sys-on-surface);
  font: var(--mat-sys-body-medium);

  --mat-sys-primary: light-dark(#005cbb, #abc7ff);
  --mat-sys-surface: light-dark(#faf9fd, #121316);
  /* ... demais variáveis --mat-sys-* do tema ... */
}
```

Originalmente, as variáveis eram geradas pelo mixin `mat.theme(...)`, em SCSS. Na migração dos estilos para CSS (commit `0dddf52`), os valores resultantes passaram a ser declarados diretamente no `:host` do `app.css`. A consequência é que o projeto não depende mais do Sass, e o custo é que uma mudança de paleta exige gerar os valores de novo.

**Custo:** o tema é repetido em cada micro-frontend. Por isso, as equipes precisam usar as mesmas paletas, ou as telas ficarão diferentes. Em um projeto real, vale publicar o tema em um pacote compartilhado.

## O risco do `mat-select`

Em versões anteriores, o painel do `select` abria em um contêiner no `body`, fora da Shadow DOM, e perdia os estilos. Por isso, esse risco foi apontado desde o início.

Na versão usada aqui, ele não se confirmou. O código-fonte do `@angular/material` define o local do painel como `'inline'` por padrão, usando o recurso nativo de **popover** do navegador:

```text
Antes: <body> → .cdk-overlay-container → painel        fora da Shadow DOM
Agora: <gateway-config> → #shadow-root → ... → painel      dentro da Shadow DOM
```

O popover aparece sobre todo o restante da página mesmo estando dentro do componente, porque o navegador o coloca em uma camada superior. O teste no Chrome confirmou: o painel ficou dentro da `shadowRoot`, com fundo e fonte corretos.

**Lição:** um risco deve ser testado na versão real, porque ele pode já não existir. Vale para os dois lados: outros componentes com overlay ainda precisam ser testados.

## Mudanças no `angular.json`

### `outputHashing: "none"`

| | Com hash (padrão) | Sem hash (aqui) |
|---|---|---|
| Nome do arquivo | `main-X7K2AB.js` | `main.js` |
| Muda a cada build? | Sim | Não |
| Cache do navegador | Pode ser eterno | Precisa de cuidado |
| Endereço estável para o Portal | Não | Sim |

O hash serve para o navegador saber que o arquivo mudou. Ao removê-lo, essa garantia se perde, e uma versão antiga pode ficar em cache. Por essa razão, o servidor que entregar o `main.js` em produção, como o Nginx, deve enviar `Cache-Control: no-cache` nesse arquivo. O `config.json` também tem nome fixo e carrega o endereço da API, mas o `loadConfig` já o pede com `cache: 'no-cache'`, o que faz o navegador conferir com o servidor antes de reaproveitar uma cópia guardada. Nenhum cabeçalho de cache está configurado neste repositório (não há Nginx aqui).

Uma alternativa, mais comum em produção, é manter o hash e publicar um arquivo de manifesto que informa o nome atual. Traz mais segurança de cache, com mais complexidade.

**Os chunks têm hash no nome, mesmo com `outputHashing: "none"`.** Observado no último `npm run build`: `main.js` e `styles.css` continuam sem hash, mas os arquivos de código dividido saem como `chunk-6DYF46O6.js` e `chunk-R6JWEYRA.js`, entre outros (o nome vem do conteúdo). A opção `outputHashing` só vale para `main.js` e `styles.css`; o nome dos chunks vem do próprio empacotador (esbuild). Consequências:

- O endereço estável para o Portal continua sendo só o do `main.js`.
- O `main.js` guarda os nomes dos chunks, e esses nomes mudam quando o conteúdo muda. Um `main.js` antigo em cache aponta para chunks que um novo build já pode ter apagado. Por isso o `main.js` deve ser sempre conferido com o servidor (`Cache-Control: no-cache`), e, ao publicar, os `chunk-*.js` novos devem chegar **antes** do `main.js` novo. Manter por um tempo os chunks da versão anterior evita erro para quem ainda tem o `main.js` antigo.
- Como o nome muda com o conteúdo, os chunks podem ser guardados em cache por muito tempo sem risco.

### Limite de CSS (`budgets`)

`anyComponentStyle` limita o CSS de cada componente, para evitar que o tamanho cresça sem ninguém notar. O padrão de 8 kB foi ultrapassado quando o tema passou a morar em um componente, e o limite subiu para 12 kB (aviso) e 16 kB (erro).

Aumentar um limite só é aceitável quando se entende o motivo. Aqui, a causa é conhecida e pontual.

### Limite do tamanho inicial (`initial`)

O `angular.json` também limita o tamanho inicial do build: aviso a partir de 500 kB e erro a partir de 1 MB. Com as telas de gateways, backends e formulário no mesmo arquivo, o `main.js` chegou a 567,4 kB (567.350 bytes), e o `ng build` mostrava o aviso `exceeded maximum budget`, sem falhar. O aviso foi resolvido com `@defer` (próxima seção), sem mexer no limite. Hoje o inicial soma 312,88 kB.

## Carregamento sob demanda com `@defer`

Quatro telas ficam dentro de um `@defer` no `app.html`: o detalhe de gateway, o detalhe de backend, o formulário de gateway e o formulário de backend. O formulário de gateway é o mais pesado, porque traz os campos do Angular Material (form field, select, checkbox e input) e os formulários reativos. Exemplo, do formulário de gateway:

```html
@defer (on immediate) {
  <app-gateway-form [id]="id" (voltar)="irParaGateways()" />
} @placeholder {
  <p class="app__message" role="status">Carregando formulário…</p>
} @loading {
  <p class="app__message" role="status">Carregando formulário…</p>
} @error {
  <p class="app__message app__message--error" role="alert">Não foi possível carregar o formulário. …</p>
}
```

- O compilador move cada componente para um arquivo separado porque ele só aparece dentro de um `@defer`. Por isso o `app.ts` mantém `GatewayDetail`, `BackendDetail`, `GatewayForm` e `BackendForm` no `imports` do componente, mas nenhum outro lugar do `App` os usa (um `viewChild` ou um `import` usado fora do template traria o código de volta para o `main.js`).
- `on immediate`: o arquivo começa a ser baixado assim que o bloco entra na tela, ou seja, ao abrir a tela. O `@placeholder` aparece por um instante, e o `@loading` enquanto o arquivo vem. Os dois usam `role="status"`, para leitores de tela anunciarem o carregamento. O `@error` usa `role="alert"` e aparece se o arquivo não carregar. Nos detalhes, o texto é "Carregando detalhes…".
- **A auditoria usa outro gatilho.** Dentro dos dois detalhes, o histórico está em um `@defer (on interaction)`: o botão "Ver histórico" é o `@placeholder`, e o chunk (`auditoria-historico`) só é baixado depois do clique ([09-detalhes-e-backends.md](09-detalhes-e-backends.md#auditoria-sob-demanda)).
- O que as duas **listas** usam do Material (botões e barra de progresso) continua no código inicial.

### Números (último `npm run build`, produção)

Medidos em `npm run build` (sem aviso de budget). Os nomes dos arquivos com hash mudam a cada build; os tamanhos são os "Raw size" e "Estimated transfer size" que o Angular imprime.

**Código inicial** (baixado ao abrir o módulo):

| Arquivo | Tamanho | Transferido |
|---|---|---|
| `main.js` | 31,97 kB | 7,14 kB |
| Chunk compartilhado maior (neste build, `chunk-6DYF46O6.js`: o Angular e o código usado por mais de um arquivo) | 263,86 kB | 69,74 kB |
| Outros seis `chunk-*.js` iniciais e o `styles.css` | cerca de 17 kB | |
| **Inicial total** | **312,88 kB** | **82,00 kB** |

Antes de qualquer `@defer`, o `main.js` sozinho tinha 567,35 kB (118,87 kB transferidos) e o `ng build` mostrava o aviso `exceeded maximum budget` (67,36 kB acima de 500 kB). Quando só o formulário de gateway estava em `@defer`, o inicial somava 302,25 kB; com as telas novas, subiu para 312,88 kB. O aviso **não aparece mais**: o inicial está abaixo do aviso (500 kB) e do erro (1 MB) do `angular.json`.

**Chunks sob demanda** (lazy):

| Chunk | Tamanho | Transferido | Quando é baixado |
|---|---|---|---|
| `gateway-form` | 79,07 kB | 13,96 kB | Ao abrir o formulário de gateway |
| `backend-detail` | 13,82 kB | 3,59 kB | Ao abrir o detalhe de backend |
| `gateway-detail` | 10,91 kB | 3,12 kB | Ao abrir o detalhe de gateway |
| `backend-form` | 10,09 kB | 3,16 kB | Ao abrir o formulário de backend |
| `auditoria-historico` | 3,45 kB | 1,29 kB | Ao clicar em "Ver histórico" |
| Compartilhado, sem nome (campo de formulário do Material, o `mat-form-field`) | 104,74 kB | 18,89 kB | Pelas telas que o usam, na primeira vez |
| Compartilhado, sem nome (`select` do Material) | 95,25 kB | 20,88 kB | Pelos dois formulários, na primeira vez |
| Compartilhado, sem nome, pequeno | 1,75 kB | 0,80 kB | Pelos dois detalhes |

O que cada tela puxa na primeira vez, somando o próprio chunk e os compartilhados que ele importa (lido nos `import` dos arquivos gerados em `dist/gateway-config/browser/`; a soma por tela **não** foi medida na rede do navegador, embora tenha sido visto que os `chunk-*.js` carregam da origem do módulo, em `:4202`):

| Tela | Chunks | Total (tamanho bruto) |
|---|---|---|
| Detalhe de gateway | `gateway-detail` e o compartilhado pequeno | 12,66 kB |
| Detalhe de backend | `backend-detail`, o `mat-form-field` e o compartilhado pequeno | 120,31 kB |
| Formulário de backend | `backend-form`, o `mat-form-field` e o `select` | 210,08 kB |
| Formulário de gateway | `gateway-form`, o `mat-form-field` e o `select` | 279,06 kB |
| Histórico de auditoria (extra, no clique) | `auditoria-historico` | 3,45 kB |

Quem abre só as listas baixa 312,88 kB em vez de 567 kB. O detalhe de gateway não puxa o Material de formulário (não tem campos de entrada); o de backend puxa o `mat-form-field` por causa do campo `ref` de "Executar pipeline". Os compartilhados são baixados uma vez: depois de abrir o formulário de gateway, o de backend só baixa os 10,09 kB do próprio chunk.

O `main.js` sozinho não é mais o "código inicial": ele importa os `chunk-*.js` iniciais por caminho relativo (o Angular e o código usado por mais de um arquivo), e o `index.html` gerado traz um `modulepreload` de cada um.

### Como o navegador acha os chunks

No `main.js` gerado (conferido em `dist/gateway-config/browser/main.js`):

- `from"./chunk-….js"`: importações estáticas, por caminho relativo (os chunks iniciais).
- `import("./chunk-….js")`: quatro importações dinâmicas, uma para cada tela em `@defer (on immediate)`, também por caminho relativo. O chunk da auditoria é importado pelas telas de detalhe, e não pelo `main.js`.

O caminho relativo de um módulo JavaScript é resolvido contra o endereço **do próprio módulo**, não da página que o carregou. O Portal cria `<script type="module" src="http://localhost:4202/main.js">`, então os chunks são pedidos a `http://localhost:4202/chunk-….js`, a origem do `gateway-config`, e não à `:3000` (a mesma regra que o `config.json` já usa com `import.meta.url`). Isso é a regra da linguagem, lida no código gerado; **não foi conferido na rede do navegador**.

### Consequências para a publicação

| Ponto | O que fazer |
|---|---|
| Arquivos servidos | Além do `main.js` e do `config.json`, o servidor serve os `chunk-*.js` **da mesma pasta** (`dist/gateway-config/browser/`). Publicar só o `main.js` quebra as telas |
| Endereço dos chunks | É relativo ao `main.js`: o endereço do `main.js` no `microfrontends.json` continua sendo o único que o Portal conhece |
| CORS | Os chunks são módulos baixados de outra origem, então também precisam de `Access-Control-Allow-Origin` (o `ng serve` já envia; um Nginx precisa ser configurado) |
| Nomes e cache | Os chunks têm hash no nome mesmo com `outputHashing: "none"`; cada build novo muda os nomes. Veja o aviso na seção de `outputHashing` acima |
| Chunk que não baixa | O `@error` mostra uma mensagem no lugar da tela (previsto pelo código; não testado com falha de rede real) |

### `serve.options`

```json
"options": {
  "port": 4202,
  "headers": {
    "Access-Control-Allow-Origin": "*"
  }
}
```

O `main.js` é baixado da origem `:3000`, e módulos JavaScript exigem CORS. Sem esse cabeçalho, o navegador bloqueia o script. O `*` é aceitável para desenvolvimento local.

## Desenvolvimento e produção

| | `ng serve` | `ng build` |
|---|---|---|
| Uso | Desenvolvimento | Publicação |
| `main.js` | Pequeno; importa vários módulos | `main.js` mais os `chunk-*.js` (vários carregados sob demanda, com `@defer`) |
| Tamanho | Não comparável | 468 kB, 104 kB transferidos (com compressão), na primeira versão da tela; depois chegou a 567,4 kB; hoje o `main.js` tem 31,97 kB e o inicial soma 312,88 kB (seção sobre `@defer`) |
| Observado na rede | `main.js`, `@vite/client`, `/@fs/...` | Só `main.js`, na primeira versão da tela; hoje, `main.js` e `chunk-*.js`, que no Chrome carregam da origem do módulo (`:4202`), e não da página do Portal |

A página `src/index.html`, usada para rodar a tela sozinha (`http://localhost:4202`), declara `<html lang="pt-BR">`. Dentro do Portal, o idioma da página vem do `index.html` do próprio Portal, que também declara `pt-BR`.

As duas versões foram testadas dentro da Shell, na primeira versão da tela. Testar só o `ng serve` não bastaria, porque é o build de produção que um servidor web entregará. Depois do `@defer`, foi conferido no Chrome, dentro do Portal, que os chunks carregam da origem do módulo e que, com um chunk ausente (404), aparece a mensagem do `@error` do formulário de gateway; as telas listadas em [09-detalhes-e-backends.md](09-detalhes-e-backends.md) foram vistas funcionando.

## Custos desta abordagem

| Custo | Efeito | Como reduzir |
|---|---|---|
| Cada `main.js` leva o Angular inteiro | Dois micro-frontends baixam o Angular duas vezes | Module Federation ou import maps, ao custo de mais acoplamento de versões |
| Tema repetido | Mais CSS por tela | Pacote compartilhado |
| Nome de tag global | Duas equipes podem colidir | Convenção de prefixo |
| Comunicação só por atributos e eventos | Dados complexos dão mais trabalho | Contrato escrito entre as equipes |

**Module Federation** é uma técnica que compartilha dependências entre aplicações em execução. Evita baixar o Angular várias vezes, mas exige versões compatíveis. O Web Component escolhido aqui tem um custo de tamanho maior, em troca de independência.

## Erros encontrados

| Erro | Causa | Lição |
|---|---|---|
| `Cannot find module 'angular/element'` | Faltavam o `@` e o `s` | O nome do pacote precisa ser exato |
| `Cannot find module '@angular/elements'` | O pacote não foi instalado | Com o `import` certo, a causa está no `node_modules` |
| `package.json` sem o pacote | `npm i` não rodou na pasta certa | O npm instala na pasta atual |
| `TS1136: Property assignment expected` | Vírgula dupla em `styleUrl: '...',,` | Ler a linha apontada pela mensagem |
| `Unknown argument: watch` | `angular.json` com `}` faltando | A mensagem pode enganar: a causa estava em outro arquivo |
| `exceeded maximum budget` | Tema em componente | Ajustar o limite, sabendo o motivo |
| Teste não achava `h1` | Conteúdo dentro da Shadow DOM | Consultar `shadowRoot` |

## Perguntas frequentes

**Por que não usar iframe?** Isolaria tudo, mas cada tela seria uma página separada, com dificuldade para tamanho, rolagem, comunicação e acessibilidade.

**Por que não usar Module Federation?** Reduz o tamanho, mas amarra as versões entre as equipes. O projeto prioriza independência e simplicidade.

**Web Component funciona fora do Angular?** Sim. O Portal é TypeScript puro e usa a tag normalmente.

**O Portal consegue ler os campos da tela?** Tecnicamente sim, porque a Shadow DOM está `open`, mas não deve. O acordo são os atributos e eventos.

**Se o Portal mudar de versão, a tela quebra?** Não, porque eles não compartilham código, só o contrato: tag, endereço e, futuramente, o token.

## Glossário

- **Custom Element:** tag HTML criada pelo desenvolvedor.
- **Upgrade:** momento em que uma tag desconhecida recebe sua definição.
- **Shadow DOM:** árvore de HTML isolada, presa a um elemento.
- **`:host`:** seletor que representa a própria tag, visto de dentro.
- **Injector:** objeto que fornece as dependências do Angular.
- **Popover:** recurso nativo que mostra um elemento acima da página.
- **Retargeting:** ajuste que esconde o interior da Shadow DOM em eventos.
- **Hash no nome do arquivo:** código que muda quando o conteúdo muda.
- **Module Federation:** compartilhamento de código entre aplicações em execução.
