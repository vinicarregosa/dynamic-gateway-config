# portal

Shell mínima em TypeScript puro. Lê `public/microfrontends.json`, cria um botão para cada item e, ao clicar, insere a tag do micro-frontend, baixa o script que a registra e espera o registro da tag.

```bash
npm install
npm run dev                    # http://localhost:3000 (falha se a porta estiver ocupada)
npm run build                  # checagem de tipos (tsc) + build do Vite
```

## Lista de micro-frontends

`public/microfrontends.json`:

```json
[
  {
    "tag": "gateway-config",
    "title": "Gateways",
    "url": "http://localhost:4202/main.js"
  }
]
```

O `url` aponta para o `main.js` do micro-frontend, então o `gateway-config` precisa estar rodando em `http://localhost:4202` (`npm start`, na pasta dele) e, para a tela ter dados, uma API que responda o contrato — em desenvolvimento, o `mock-server` em `http://localhost:3001` —, conforme o `apiUrl` do `config.json` do `gateway-config`. O endereço da API não fica no Portal: quem o lê é o `gateway-config`, do `config.json` ao lado do `main.js`. No build de produção, o `main.js` importa `chunk-*.js` por caminho relativo (os iniciais e os dos detalhes e formulários carregados sob demanda), e eles precisam estar na mesma pasta que ele (o Portal só conhece o endereço do `main.js`).

Adicionar uma tela é incluir uma entrada nessa lista, sem alterar o código do Portal.

## Quando o micro-frontend falha

Depois que o `<script>` carrega (`onload`), o Portal espera a tag ser registrada (`customElements.whenDefined`), com limite de 5 s. A espera está em `src/aguardar-elemento.ts` (`aguardarElemento(tag, limiteMs = 5000, registro = customElements)`, uma `Promise.race` entre o registro e um temporizador). Se o módulo não registrar a tag (por exemplo, porque o `config.json` do `gateway-config` falhou), o Portal mostra, no lugar da tela, um alerta com a mensagem abaixo, e o erro vai para o console:

```text
Não foi possível carregar "Gateways": o módulo não registrou o elemento <gateway-config> em 5 s. Veja o console.
```

Se o download do script falhar, a mensagem é outra: `Não foi possível carregar "Gateways": não foi possível baixar <url>. Veja o console.` A mensagem só aparece se a aba ainda estiver marcada com `aria-current`, para não apagar a tela de outra aba aberta depois.

Isso substitui a antiga tela em branco sem aviso, que acontecia quando o `config.json` falhava.

## Testes

O Portal **não tem testes automatizados**: `npm run build` faz só a checagem de tipos (`tsc --noEmit`) e o build do Vite. O comportamento de falha descrito acima foi visto no Chrome em um caso: `config.json` ausente, em que a tag não é registrada e o Portal mostra a mensagem após 5 s. O caso de o script do módulo não baixar não foi visto no navegador. Também foram vistas no Chrome, com o Portal, o módulo e o mock rodando, as telas do `gateway-config` listadas em [docs/09-detalhes-e-backends.md](../docs/09-detalhes-e-backends.md).

O funcionamento completo está em [docs/07-portal.md](../docs/07-portal.md).
