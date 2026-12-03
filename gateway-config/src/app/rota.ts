// A tela atual. O `nome` diz qual é.
// 'form' é o formulário de gateway (sem `id`, cria um gateway novo; com `id`, edita).
// 'backend-form' é o formulário de backend, com a mesma regra para o `id`.
export type Tela =
  | { nome: 'gateways' }
  | { nome: 'gateway-detalhe'; id: number }
  | { nome: 'backends' }
  | { nome: 'backend-detalhe'; id: number }
  | { nome: 'form'; id?: number }
  | { nome: 'backend-form'; id?: number };

// Rotas no hash da URL (a parte depois do #). Duas funções puras, sem tocar na janela:
//   #/gateways                lista de gateways (também é a tela para qualquer hash desconhecido)
//   #/gateways/novo           formulário de gateway novo
//   #/gateways/{id}           detalhe do gateway (id inteiro positivo)
//   #/gateways/{id}/editar    formulário de edição de gateway
//   #/backends                lista de backends
//   #/backends/novo           formulário de backend novo
//   #/backends/{id}           detalhe do backend
//   #/backends/{id}/editar    formulário de edição de backend
// O id é validado por regex: começa em 1-9 (sem zero à esquerda, que não seria o formato canônico)
// e precisa caber em um inteiro seguro do JavaScript.
const EDICAO = /^\/gateways\/([1-9]\d*)\/editar$/;
const DETALHE_GATEWAY = /^\/gateways\/([1-9]\d*)$/;
const DETALHE_BACKEND = /^\/backends\/([1-9]\d*)$/;
const EDICAO_BACKEND = /^\/backends\/([1-9]\d*)\/editar$/;

// Devolve o id se o texto casar com a regex e for um inteiro seguro; senão, undefined.
function lerId(regex: RegExp, caminho: string): number | undefined {
  const achou = regex.exec(caminho);
  if (achou && Number.isSafeInteger(Number(achou[1]))) {
    return Number(achou[1]);
  }
  return undefined;
}

export function lerRota(hash: string): Tela {
  const caminho = hash.replace(/^#/, '');

  if (caminho === '/backends') {
    return { nome: 'backends' };
  }
  if (caminho === '/backends/novo') {
    return { nome: 'backend-form' };
  }
  if (caminho === '/gateways/novo') {
    return { nome: 'form' };
  }

  const idEdicao = lerId(EDICAO, caminho);
  if (idEdicao !== undefined) {
    return { nome: 'form', id: idEdicao };
  }
  const idDetalheGateway = lerId(DETALHE_GATEWAY, caminho);
  if (idDetalheGateway !== undefined) {
    return { nome: 'gateway-detalhe', id: idDetalheGateway };
  }
  const idDetalheBackend = lerId(DETALHE_BACKEND, caminho);
  if (idDetalheBackend !== undefined) {
    return { nome: 'backend-detalhe', id: idDetalheBackend };
  }
  const idEdicaoBackend = lerId(EDICAO_BACKEND, caminho);
  if (idEdicaoBackend !== undefined) {
    return { nome: 'backend-form', id: idEdicaoBackend };
  }

  // Vazio, "#/gateways" ou qualquer coisa que não reconhecemos: a lista de gateways.
  return { nome: 'gateways' };
}

export function escreverRota(tela: Tela): string {
  switch (tela.nome) {
    case 'backends':
      return '#/backends';
    case 'backend-detalhe':
      return `#/backends/${tela.id}`;
    case 'backend-form':
      return tela.id === undefined ? '#/backends/novo' : `#/backends/${tela.id}/editar`;
    case 'form':
      return tela.id === undefined ? '#/gateways/novo' : `#/gateways/${tela.id}/editar`;
    case 'gateway-detalhe':
      return `#/gateways/${tela.id}`;
    case 'gateways':
      return '#/gateways';
  }
}
