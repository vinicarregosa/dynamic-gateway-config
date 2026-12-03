import { Tela, escreverRota, lerRota } from './rota';

describe('rota', () => {
  describe('lerRota', () => {
    it('lê cada formato válido', () => {
      expect(lerRota('#/gateways')).toEqual({ nome: 'gateways' });
      expect(lerRota('#/gateways/novo')).toEqual({ nome: 'form' });
      expect(lerRota('#/gateways/2/editar')).toEqual({ nome: 'form', id: 2 });
      expect(lerRota('#/backends')).toEqual({ nome: 'backends' });
    });

    it('lê os formatos de detalhe e de backend', () => {
      expect(lerRota('#/gateways/2')).toEqual({ nome: 'gateway-detalhe', id: 2 });
      expect(lerRota('#/backends/novo')).toEqual({ nome: 'backend-form' });
      expect(lerRota('#/backends/3')).toEqual({ nome: 'backend-detalhe', id: 3 });
      expect(lerRota('#/backends/3/editar')).toEqual({ nome: 'backend-form', id: 3 });
    });

    it('aceita o hash sem o # inicial', () => {
      expect(lerRota('/gateways/7/editar')).toEqual({ nome: 'form', id: 7 });
    });

    it('hash vazio cai na lista de gateways', () => {
      expect(lerRota('')).toEqual({ nome: 'gateways' });
      expect(lerRota('#')).toEqual({ nome: 'gateways' });
      expect(lerRota('#/')).toEqual({ nome: 'gateways' });
    });

    it('rota desconhecida cai na lista de gateways', () => {
      expect(lerRota('#/outra-coisa')).toEqual({ nome: 'gateways' });
      expect(lerRota('#/gateways/2/editar/extra')).toEqual({ nome: 'gateways' });
      expect(lerRota('#/gateways/2/detalhe')).toEqual({ nome: 'gateways' });
      expect(lerRota('#/gateways/novo/extra')).toEqual({ nome: 'gateways' });
      expect(lerRota('#/gateways/')).toEqual({ nome: 'gateways' });
      expect(lerRota('#/backends/')).toEqual({ nome: 'gateways' });
      expect(lerRota('#/backends/3/editar/extra')).toEqual({ nome: 'gateways' });
      expect(lerRota('#/backends/novo/extra')).toEqual({ nome: 'gateways' });
      expect(lerRota('#/Backends')).toEqual({ nome: 'gateways' });
    });

    it('id inválido cai na lista de gateways', () => {
      for (const id of ['0', '-1', 'abc', '1.5', '', '1e3', '0002', ' 2', '+2']) {
        expect(lerRota(`#/gateways/${id}/editar`)).toEqual({ nome: 'gateways' });
      }
    });

    it('id inválido nos formatos novos cai na lista de gateways', () => {
      for (const id of ['0', '-1', 'abc', '1.5', '', '1e3', '0002', ' 2', '+2']) {
        expect(lerRota(`#/gateways/${id}`)).toEqual({ nome: 'gateways' });
        expect(lerRota(`#/backends/${id}`)).toEqual({ nome: 'gateways' });
        expect(lerRota(`#/backends/${id}/editar`)).toEqual({ nome: 'gateways' });
      }
    });

    it('id grande demais para um inteiro seguro cai na lista de gateways', () => {
      expect(lerRota('#/gateways/99999999999999999999/editar')).toEqual({ nome: 'gateways' });
      expect(lerRota('#/gateways/99999999999999999999')).toEqual({ nome: 'gateways' });
      expect(lerRota('#/backends/99999999999999999999')).toEqual({ nome: 'gateways' });
      expect(lerRota('#/backends/99999999999999999999/editar')).toEqual({ nome: 'gateways' });
    });
  });

  describe('escreverRota', () => {
    it('escreve cada tela', () => {
      expect(escreverRota({ nome: 'gateways' })).toBe('#/gateways');
      expect(escreverRota({ nome: 'form' })).toBe('#/gateways/novo');
      expect(escreverRota({ nome: 'form', id: 2 })).toBe('#/gateways/2/editar');
      expect(escreverRota({ nome: 'backends' })).toBe('#/backends');
      expect(escreverRota({ nome: 'gateway-detalhe', id: 2 })).toBe('#/gateways/2');
      expect(escreverRota({ nome: 'backend-form' })).toBe('#/backends/novo');
      expect(escreverRota({ nome: 'backend-detalhe', id: 3 })).toBe('#/backends/3');
      expect(escreverRota({ nome: 'backend-form', id: 3 })).toBe('#/backends/3/editar');
    });
  });

  describe('lerRota e escreverRota são inversas', () => {
    const telas: Tela[] = [
      { nome: 'gateways' },
      { nome: 'backends' },
      { nome: 'form' },
      { nome: 'form', id: 1 },
      { nome: 'form', id: 123 },
      { nome: 'gateway-detalhe', id: 1 },
      { nome: 'gateway-detalhe', id: 123 },
      { nome: 'backend-detalhe', id: 1 },
      { nome: 'backend-form' },
      { nome: 'backend-form', id: 123 },
    ];

    it('lerRota(escreverRota(tela)) devolve a mesma tela', () => {
      for (const tela of telas) {
        expect(lerRota(escreverRota(tela))).toEqual(tela);
      }
    });

    it('escreverRota(lerRota(hash)) devolve o mesmo hash, quando ele é válido', () => {
      for (const hash of [
        '#/gateways',
        '#/backends',
        '#/gateways/novo',
        '#/gateways/42/editar',
        '#/gateways/42',
        '#/backends/novo',
        '#/backends/42',
        '#/backends/42/editar',
      ]) {
        expect(escreverRota(lerRota(hash))).toBe(hash);
      }
    });
  });
});
