# Documentação

Esta pasta explica cada parte do código do projeto. Cada documento cobre uma parte do projeto e pode ser lido de forma independente, mas a ordem abaixo vai do panorama geral ao detalhe.

| Documento | Parte do projeto | Conteúdo |
|---|---|---|
| [01-arquitetura.md](01-arquitetura.md) | Visão geral | Micro-frontends, caminho de uma requisição, contrato da API, API simulada (mock), modelo de dois níveis, navegação pelo hash da URL (8 rotas, deep link, foco), onde cada informação aparece, indicadores independentes, auditoria sob demanda, `@defer`, `config.json`, limites e fora do escopo |
| [02-projeto.md](02-projeto.md) | Repositório e `gateway-config/` | Como executar, como o projeto foi criado, fluxo de commits e como desfazer alterações |
| [03-mock-server.md](03-mock-server.md) | `mock-server/` | Rotas (toda a feature Gateway do swagger), validação de gateway e de backend, o que o mock simula (pipelines que avançam, verificar, versão em texto puro, timestamps de 20 caracteres), auditoria, formato de erro, dados semente, CORS, os 288 testes e limitações |
| [04-service.md](04-service.md) | `app.config.ts`, model e service | Injeção de dependência, tipagem, testes e erros |
| [05-tela.md](05-tela.md) | Componente `DynamicConfig` | Fluxo da tela, `switchMap`, signals, formulário reativo, acessibilidade (`aria-pressed`, títulos), testes e erros |
| [06-web-component.md](06-web-component.md) | `main.ts`, `config.ts`, `App` e `angular.json` | Custom Elements, leitura e validação do `config.json`, Shadow DOM, tema, `@defer` (detalhes e formulários em chunks separados), tamanho do build, custos e perguntas frequentes |
| [07-portal.md](07-portal.md) | `portal/` | Sequência completa, código comentado (inclusive `aguardarElemento`), Vite, falhas e perguntas frequentes |
| [08-gateways-e-formulario.md](08-gateways-e-formulario.md) | `features/gateways/` (lista e formulário) | Lista de gateways paginada com status agregado atualizado automaticamente, rotas (hash), formulário de cadastro e edição, reaproveitamento do `DynamicConfig` e tratamento de erros |
| [09-detalhes-e-backends.md](09-detalhes-e-backends.md) | `features/gateways/gateway-detail`, `features/backends/`, `features/auditoria/`, `features/indicador/`, `carga.ts` e `foco-no-titulo.ts` | Detalhe de gateway e de backend, indicadores independentes (`app-indicador`, `Carga`, `Acao`), verificar, executar pipeline, formulário de backend (erro `400` por campo), lista de backends, auditoria sob demanda e foco no título |

## Exemplos

| Arquivo | Conteúdo |
|---|---|
| [exemplos/server.comentado.mjs](exemplos/server.comentado.mjs) | Cópia da **primeira versão** do `mock-server/server.mjs` (só rotas de plugins), com comentários linha a linha, executável na porta 3101 |

## Convenções

- Os documentos descrevem o estado atual do código. Quando um trecho aparece "simplificado", o texto avisa.
- O que não existe no swagger do mentor é marcado como **HIPÓTESE**, com a premissa adotada pelo mock: os campos `plugin` e `configuracao`, o corpo de erro `400` com `errors[]`, o formato da auditoria, os valores de status de pipeline e as regras adotadas pelo mock (contagens, `urlConsultada`, textos do banco e o ator fixo da auditoria).
- O comportamento descrito foi verificado por testes automatizados (Angular: 294 testes em 17 arquivos; mock: 288 testes; o Portal não tem testes) e, para a API, por `curl` contra o mock. Os documentos não afirmam o que a tela faz no navegador, salvo quando o texto diz que foi visto lá: nos ensaios históricos de [05-tela.md](05-tela.md) e [06-web-component.md](06-web-component.md) e na lista de [09-detalhes-e-backends.md](09-detalhes-e-backends.md) (Chrome, com Portal, módulo e mock) e no [README da raiz](../README.md) (Chrome, com Portal, módulo e mock).
- Nos textos da tela, **provedor** é o tipo de gateway do catálogo (Kong, 3scale); **gateway** é o cadastro de uma instância. No código e na API, o provedor se chama `plugin`.
- Termos técnicos são definidos na primeira vez em que aparecem, e cada documento termina com um glossário.
- Cada decisão de projeto é registrada com a alternativa descartada e o custo assumido.
