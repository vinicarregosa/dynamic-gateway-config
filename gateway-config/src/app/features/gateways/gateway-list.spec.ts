import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { GatewayResponseDTO } from './gateway.model';
import { GatewayList } from './gateway-list';

const API_URL = 'http://localhost:3001';

describe('GatewayList', () => {
  let fixture: ComponentFixture<GatewayList>;
  let httpTesting: HttpTestingController;
  let element: HTMLElement;

  const gateways: GatewayResponseDTO[] = [
    {
      id: 1,
      nome: 'Gateway Pagamentos',
      ativo: true,
      host: 'gw-pag.internal',
      porta: '8080',
      plugin: 'kong',
      backends: [{ id: 1 }, { id: 2 }],
    },
    { id: 3, nome: 'Gateway Antigo', ativo: false, backends: [] },
  ];

  const linhas = () => element.querySelectorAll('tbody tr');
  const celulas = (linha: number) =>
    [...linhas()[linha].querySelectorAll('td')].map((td) => td.textContent?.trim());
  const botao = (rotulo: string) =>
    element.querySelector<HTMLButtonElement>(`button[aria-label="${rotulo}"]`)!;

  async function carregarLista(): Promise<void> {
    await fixture.whenStable();
    httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
    await fixture.whenStable();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [GatewayList],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(GatewayList);
    element = fixture.nativeElement;
  });

  afterEach(() => {
    httpTesting.verify();
    vi.restoreAllMocks();
  });

  it('lista os gateways com provedor, host:porta, situação e nº de backends', async () => {
    await carregarLista();

    expect(linhas().length).toBe(2);
    expect(celulas(0).slice(0, 5)).toEqual([
      'Gateway Pagamentos',
      'kong',
      'gw-pag.internal:8080',
      'Ativo',
      '2',
    ]);
  });

  it('mostra traço sem provedor ou endereço e zero sem backends', async () => {
    await carregarLista();

    expect(celulas(1).slice(0, 5)).toEqual(['Gateway Antigo', '—', '—', 'Inativo', '0']);
  });

  it('avisa quando não há gateways', async () => {
    await fixture.whenStable();
    httpTesting.expectOne(`${API_URL}/v1/gateways`).flush([]);
    await fixture.whenStable();

    expect(element.querySelector('table')).toBeNull();
    expect(element.textContent).toContain('Nenhum gateway cadastrado');
  });

  it('mostra um erro quando o carregamento falha e permite tentar de novo', async () => {
    await fixture.whenStable();
    httpTesting
      .expectOne(`${API_URL}/v1/gateways`)
      .flush(null, { status: 500, statusText: 'Erro interno' });
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Não foi possível carregar os gateways',
    );

    [...element.querySelectorAll('button')].find((b) => b.textContent?.includes('Tentar'))!.click();
    httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(linhas().length).toBe(2);
  });

  it('avisa o pai ao clicar em Novo gateway e em Editar', async () => {
    const novo = vi.fn();
    const editar = vi.fn();
    fixture.componentInstance.novo.subscribe(novo);
    fixture.componentInstance.editar.subscribe(editar);
    await carregarLista();

    [...element.querySelectorAll('button')]
      .find((b) => b.textContent?.includes('Novo gateway'))!
      .click();
    botao('Editar Gateway Antigo').click();

    expect(novo).toHaveBeenCalledTimes(1);
    expect(editar).toHaveBeenCalledWith(3);
  });

  it('avisa o pai com o id ao clicar em Detalhes', async () => {
    const detalhes = vi.fn();
    fixture.componentInstance.detalhes.subscribe(detalhes);
    await carregarLista();

    botao('Detalhes de Gateway Pagamentos').click();
    botao('Detalhes de Gateway Antigo').click();

    expect(detalhes.mock.calls).toEqual([[1], [3]]);
  });

  describe('ativar e desativar', () => {
    it('desativa um gateway ativo e atualiza só a linha dele', async () => {
      await carregarLista();

      botao('Desativar Gateway Pagamentos').click();
      const pedido = httpTesting.expectOne(`${API_URL}/v1/gateways/1/desativar`);
      expect(pedido.request.method).toBe('PATCH');
      pedido.flush({ ...gateways[0], ativo: false });
      await fixture.whenStable();

      expect(celulas(0)[3]).toBe('Inativo');
      expect(botao('Ativar Gateway Pagamentos')).not.toBeNull();
      expect(celulas(1)[0]).toBe('Gateway Antigo');
    });

    it('ativa um gateway inativo sem recarregar a lista', async () => {
      await carregarLista();

      botao('Ativar Gateway Antigo').click();
      httpTesting
        .expectOne(`${API_URL}/v1/gateways/3/ativar`)
        .flush({ ...gateways[1], ativo: true });
      await fixture.whenStable();

      expect(celulas(1)[3]).toBe('Ativo');
      httpTesting.expectNone(`${API_URL}/v1/gateways`);
    });

    it('duas ações em linhas diferentes: terminar a da linha A não reabilita a linha B', async () => {
      await carregarLista();

      botao('Desativar Gateway Pagamentos').click();
      botao('Ativar Gateway Antigo').click();
      const pedidoA = httpTesting.expectOne(`${API_URL}/v1/gateways/1/desativar`);
      const pedidoB = httpTesting.expectOne(`${API_URL}/v1/gateways/3/ativar`);
      await fixture.whenStable();

      // As duas linhas ocupadas.
      expect(botao('Editar Gateway Pagamentos').disabled).toBe(true);
      expect(botao('Editar Gateway Antigo').disabled).toBe(true);

      // A termina: só a linha A volta a aceitar cliques.
      pedidoA.flush({ ...gateways[0], ativo: false });
      await fixture.whenStable();
      expect(botao('Ativar Gateway Pagamentos').disabled).toBe(false);
      expect(botao('Editar Gateway Antigo').disabled).toBe(true);
      expect(botao('Ativar Gateway Antigo').disabled).toBe(true);
      expect(botao('Excluir Gateway Antigo').disabled).toBe(true);

      // B termina: tudo liberado.
      pedidoB.flush({ ...gateways[1], ativo: true });
      await fixture.whenStable();
      expect(botao('Desativar Gateway Antigo').disabled).toBe(false);
      expect(botao('Editar Gateway Antigo').disabled).toBe(false);
    });

    it('mostra um erro e mantém a linha quando a API falha', async () => {
      await carregarLista();

      botao('Desativar Gateway Pagamentos').click();
      httpTesting
        .expectOne(`${API_URL}/v1/gateways/1/desativar`)
        .flush(null, { status: 500, statusText: 'Erro interno' });
      await fixture.whenStable();

      expect(element.querySelector('[role="alert"]')?.textContent).toContain(
        'Não foi possível alterar o gateway',
      );
      expect(celulas(0)[3]).toBe('Ativo');
    });
  });

  describe('excluir', () => {
    it('remove a linha depois de confirmar', async () => {
      const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
      await carregarLista();

      botao('Excluir Gateway Pagamentos').click();
      const pedido = httpTesting.expectOne(`${API_URL}/v1/gateways/1`);
      expect(pedido.request.method).toBe('DELETE');
      pedido.flush(null);
      await fixture.whenStable();

      expect(confirmar).toHaveBeenCalledWith('Excluir o gateway "Gateway Pagamentos"?');
      expect(linhas().length).toBe(1);
      expect(celulas(0)[0]).toBe('Gateway Antigo');
    });

    it('não chama a API se o usuário cancelar', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(false);
      await carregarLista();

      botao('Excluir Gateway Pagamentos').click();

      httpTesting.expectNone(`${API_URL}/v1/gateways/1`);
      expect(linhas().length).toBe(2);
    });

    it('mantém a linha e mostra um erro quando a API falha', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      await carregarLista();

      botao('Excluir Gateway Pagamentos').click();
      httpTesting
        .expectOne(`${API_URL}/v1/gateways/1`)
        .flush(null, { status: 404, statusText: 'Não encontrado' });
      await fixture.whenStable();

      expect(linhas().length).toBe(2);
      expect(element.querySelector('[role="alert"]')?.textContent).toContain(
        'Não foi possível excluir o gateway',
      );
    });
  });
});
