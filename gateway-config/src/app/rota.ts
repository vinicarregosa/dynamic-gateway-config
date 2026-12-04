export type Tela =
  | { nome: 'gateways' }
  | { nome: 'gateway-detalhe'; id: number }
  | { nome: 'backends' }
  | { nome: 'backend-detalhe'; id: number }
  | { nome: 'form'; id?: number }
  | { nome: 'backend-form'; id?: number };

const EDICAO = /^\/gateways\/([1-9]\d*)\/editar$/;
const DETALHE_GATEWAY = /^\/gateways\/([1-9]\d*)$/;
const DETALHE_BACKEND = /^\/backends\/([1-9]\d*)$/;
const EDICAO_BACKEND = /^\/backends\/([1-9]\d*)\/editar$/;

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
