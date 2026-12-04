# API Center — Componente Gateway

Interface de administração dos gateways de API do API Center. O componente cadastra os gateways (Kong, 3scale e os que vierem), descreve os campos exigidos por cada provedor e aplica a configuração, sem uma tela escrita para cada fornecedor.

O Gateway atua no plano de controle: ele descreve, valida, armazena e aplica configuração. O tráfego das APIs continua passando pelo provedor.

## Conteúdo

- [Visão geral](#visão-geral)
- [Arquitetura](#arquitetura)
- [Estrutura do repositório](#estrutura-do-repositório)
- [Requisitos](#requisitos)
- [Como executar](#como-executar)
- [Telas e rotas](#telas-e-rotas)
- [Contrato da API](#contrato-da-api)
- [Configuração de ambiente](#configuração-de-ambiente)
- [Scripts](#scripts)
- [Testes e verificação](#testes-e-verificação)
- [Convenções](#convenções)
- [Limitações](#limitações)

## Visão geral

O API Center responde a quatro perguntas: quais backends existem, como são classificados, quais gateways os expõem e como cada gateway é configurado. Este repositório entrega a terceira e a quarta.

| Recurso | Descrição |
|---|---|
| Catálogo de provedores | Tipos de gateway disponíveis (`kong`, `3scale`), com os atributos que cada um exige |
| Cadastro de gateways | Instâncias com nome, host, porta, contexto, limites e backends vinculados |
| Configuração por provedor | Bloco `configuracao` validado contra o esquema do provedor escolhido |
| Indicadores | Status agregado dos backends, versão no GitLab, contagem de endpoints e pipelines |
| Backends | Cadastro, detalhe, verificação de saúde, validação de versão e execução de pipeline |
| Auditoria | Histórico de alterações de gateways e backends, sob demanda |

O ponto central do desenho é a **configuração orientada a metadados**: a API descreve os campos de cada provedor (`name`, `type`, `values`, `default`) e a interface desenha o formulário a partir dessa descrição. Incorporar um provedor cujos campos sejam `url` ou `select` exige dados, não código, e não exige publicar frontend.

## Arquitetura

```
┌──────────────┐        ┌───────────────────────────┐
│    Shell     │  tag   │   Gateway (este repo)     │
│  (portal)    │───────▶│  Web Component            │
└──────────────┘        │  <gateway-config>         │
                        └────────────┬──────────────┘
                                     │ HTTP/JSON
                                     ▼
                        ┌───────────────────────────┐
                        │   API do API Center       │
                        │   (mock neste repo)       │
                        └────────────┬──────────────┘
                                     │ API administrativa
                                     ▼
                        ┌───────────────────────────┐
                        │  Provedor: Kong / 3scale  │
                        └───────────────────────────┘
```

**Micro-frontend.** O módulo é um artefato de interface próprio, com build e publicação independentes. É empacotado como Custom Element e usa Shadow DOM real, de modo que o CSS da Shell e o do módulo não se misturam. A Shell conhece apenas a tag e a URL do artefato.

**Descoberta de módulos.** O portal lê um catálogo JSON em tempo de execução (`portal/public/microfrontends.json`), com `tag`, `title` e `url`. Acrescentar um módulo não exige recompilar a Shell.

**Núcleo estável com plugins.** O backend concentra o que não varia (registro de provedores, validação canônica, persistência, credenciais, auditoria) e cada fornecedor é um plugin que cumpre um contrato comum. O contrato é versionado por `spiVersion`.

**Credenciais somente de escrita.** O valor de uma credencial de provedor nunca é devolvido ao navegador: a leitura retorna apenas `configured: true`.

As decisões de arquitetura estão registradas no ADR do componente (`adr-gateway.md`, no repositório de arquitetura do API Center, mantido fora deste). Os identificadores `ADR-GW-01` a `ADR-GW-10` são citados ao longo do código e da documentação.

## Estrutura do repositório

```
.
├── gateway-config/          Micro-frontend Angular (o componente)
│   ├── public/
│   │   ├── config.json      Endereço da API, lido em tempo de execução
│   │   └── index.html       Página que hospeda a tag para desenvolvimento
│   └── src/app/
│       ├── features/
│       │   ├── gateways/    Lista, detalhe, formulário e serviço
│       │   ├── backends/    Lista, detalhe, formulário e serviço
│       │   ├── dynamic-config/  Formulário gerado a partir de metadados
│       │   ├── indicador/   Caixa de indicador (estado e conteúdo)
│       │   └── auditoria/   Histórico de alterações
│       ├── carga.ts         Estado de uma leitura
│       ├── acao.ts          Estado de uma ação disparada por botão
│       ├── rota.ts          Rotas no hash da URL
│       └── app.ts           Casca: menu, troca de tela e foco
├── mock-server/             API simulada (Node.js puro, sem dependências)
│   ├── server.mjs           Rotas HTTP
│   ├── validacao*.mjs       Validação dos corpos de POST/PUT
│   ├── simulacao.mjs        Regras de status, pipelines e contagens
│   ├── auditoria.mjs        Histórico em memória
│   └── data/                Dados de apoio (plugins, atributos, gateways, backends)
├── portal/                  Shell mínima que carrega o micro-frontend
│   ├── public/microfrontends.json
│   └── src/main.ts
└── docs/                    Documentação de apoio por tema
```

## Requisitos

| Item | Versão |
|---|---|
| Node.js | 22 LTS ou superior |
| npm | 10 ou superior |
| Navegador | Chrome, Firefox ou Edge atuais (Custom Elements, Shadow DOM) |

O `mock-server` não tem dependências: roda com o Node, sem `npm install`.

## Como executar

Três processos, em terminais separados.

**1. API simulada** — porta 3001

```bash
cd mock-server
node server.mjs
```

**2. Micro-frontend** — porta 4202

```bash
cd gateway-config
npm install
npm start
```

**3. Portal** — porta 3000

```bash
cd portal
npm install
npm run dev
```

| Endereço | O que é |
|---|---|
| <http://localhost:3000> | Portal com o módulo carregado |
| <http://localhost:4202> | Módulo isolado, útil para depurar |
| <http://localhost:3001/health> | Saúde da API simulada |

O `config.json` do módulo aponta para `http://localhost:3001`. Se a API estiver em outra porta, ajuste o arquivo antes de subir o módulo.

## Telas e rotas

A navegação usa o hash da URL, sem o roteador do Angular: o roteador depende do `path` e do `<base href>` da página, que pertencem à Shell. O hash não exige fallback no servidor e o botão voltar do navegador funciona.

| Rota | Tela |
|---|---|
| `#/gateways` | Lista de gateways (rota padrão) |
| `#/gateways/novo` | Cadastro de gateway |
| `#/gateways/{id}` | Detalhe do gateway |
| `#/gateways/{id}/editar` | Edição do gateway |
| `#/backends` | Lista de backends |
| `#/backends/novo` | Cadastro de backend |
| `#/backends/{id}` | Detalhe do backend |
| `#/backends/{id}/editar` | Edição do backend |

Hash inválido e id inexistente caem na lista de gateways.

## Contrato da API

O frontend consome este contrato; o `mock-server` é a implementação de referência para desenvolvimento. Todas as rotas respondem JSON, exceto onde indicado.

### Provedores

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/plugins` | Provedores disponíveis |
| `GET` | `/plugins/{id}/attributes` | Esquema de atributos do provedor |

### Gateways

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/v1/gateways` | Lista |
| `POST` | `/v1/gateways` | Cadastra |
| `GET` | `/v1/gateways/{id}` | Detalhe |
| `PUT` | `/v1/gateways/{id}` | Atualiza |
| `DELETE` | `/v1/gateways/{id}` | Exclui |
| `PATCH` | `/v1/gateways/{id}/ativar` | Ativa |
| `PATCH` | `/v1/gateways/{id}/desativar` | Desativa |
| `GET` | `/v1/gateways/{id}/status` | Status agregado dos backends |
| `GET` | `/v1/gateways/{id}/versao` | Versão no GitLab |
| `GET` | `/v1/gateways/{id}/pipelines` | Pipelines |
| `GET` | `/v1/gateways/{id}/pipeline/status` | Status do pipeline |
| `GET` | `/v1/gateways/{id}/endpoints/contagem` | Contagem de endpoints |

### Backends

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/v1/backends` | Lista paginada (`page`, `size`, `ambiente`, `status`) |
| `POST` | `/v1/backends` | Cadastra |
| `GET` | `/v1/backends/{id}` | Detalhe |
| `PUT` | `/v1/backends/{id}` | Atualiza |
| `DELETE` | `/v1/backends/{id}` | Exclui |
| `GET` | `/v1/backends/{id}/status` | Último status guardado |
| `GET` | `/v1/backends/{id}/statuspipe` | Status do pipeline |
| `GET` | `/v1/backends/{id}/versao` | Versão (texto puro) |
| `GET` | `/v1/backends/{id}/versao/validar` | Valida a versão |
| `GET` | `/v1/backends/{id}/db/status` | Status do banco |
| `GET` | `/v1/backends/{id}/apis/contagem` | Contagem de APIs |
| `POST` | `/v1/backends/{id}/verificar` | Verifica a saúde e grava o resultado |
| `POST` | `/v1/backends/{id}/runpipe` | Executa um pipeline |

### Auditoria

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/v1/auditoria/gateways/{id}` | Histórico do gateway |
| `GET` | `/v1/auditoria/backends/{id}` | Histórico do backend |

Erros de validação respondem `400` com `{ status, message, timestamp, errors: [{ campo, mensagem }] }`.

## Configuração de ambiente

O endereço da API não fica no código. Antes de iniciar o Angular, o `main.ts` lê o `config.json` que fica **ao lado do `main.js`**:

```json
{ "apiUrl": "http://localhost:3001" }
```

O valor precisa ser `http://` ou `https://` e não pode terminar em `/`. Sem o arquivo, a tag não é registrada e o portal mostra uma mensagem de erro. O mesmo artefato aponta para ambientes diferentes sem recompilar.

O portal descobre os módulos pelo catálogo:

```json
[
  {
    "tag": "gateway-config",
    "title": "Gateways",
    "url": "http://localhost:4202/main.js"
  }
]
```

## Scripts

### `gateway-config/`

| Comando | Efeito |
|---|---|
| `npm start` | Servidor de desenvolvimento em `http://localhost:4202` |
| `npm run build` | Build de produção em `dist/gateway-config/browser/` |
| `npx ng test --watch=false` | Testes unitários, uma execução |

### `mock-server/`

| Comando | Efeito |
|---|---|
| `node server.mjs` | Sobe a API em `http://localhost:3001` |
| `PORT=4000 node server.mjs` | Sobe em outra porta |
| `node --test` | Testes de validação, simulação, auditoria e HTTP |

### `portal/`

| Comando | Efeito |
|---|---|
| `npm run dev` | Servidor de desenvolvimento em `http://localhost:3000` |
| `npm run build` | Checagem de tipos e build estático |

## Testes e verificação

| Conjunto | Comando | Cobertura atual |
|---|---|---|
| Módulo | `cd gateway-config && npx ng test --watch=false` | 294 testes em 17 arquivos (Vitest) |
| API simulada | `cd mock-server && node --test` | 288 testes |
| Portal | `cd portal && npm run build` | Sem testes automatizados; checagem de tipos e build |
| Build do módulo | `cd gateway-config && npm run build` | Compilação AOT dos templates |

Os testes do módulo simulam a API com `HttpTestingController`: cobrem serviços, listas, detalhes, formulários, o formulário dinâmico, os indicadores, as classes de estado, as rotas, o carregamento do `config.json`, a casca e o foco ao trocar de tela. Os testes do mock sobem o servidor em uma porta livre e fazem requisições HTTP reais, incluindo o contrato de cada DTO.

## Convenções

- **TypeScript estrito** em todo o frontend; templates verificados pelo compilador Angular (AOT).
- **Prettier** com `printWidth: 100` e aspas simples; HTML no parser `angular`.
- **Domínio em português** nos nomes de modelos, campos e serviços, acompanhando o contrato da API.
- **Sem comentários no código**: a intenção fica nos nomes, nos tipos e nos testes. Decisões de arquitetura ficam no ADR.
- **Estado explícito**: cada leitura é uma `Carga`, cada ação de botão é uma `Acao`, e os dois expõem `carregando`, valor e erro.

## Limitações

- O `mock-server` mantém os dados **em memória**: reiniciar restaura a semente e zera a auditoria.
- Não há autenticação no ambiente de desenvolvimento. O contrato prevê Keycloak com JWT no `Authorization: Bearer`; o mock não valida token.
- O CORS do mock é aberto (`*`) para uso local, e o servidor de desenvolvimento do módulo também libera a origem.
- O portal é mínimo: serve para exercitar o contrato Shell–módulo, não é a Shell de produção.
- A disponibilidade e a latência do tráfego das APIs pertencem ao provedor (Kong, 3scale), não a este componente.
- Pipeline e versão são simulados a partir de dados estáticos (`mock-server/data/`).
