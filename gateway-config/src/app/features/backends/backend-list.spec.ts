import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PageBackendResponseDTO } from './backend.model';
import { BackendList } from './backend-list';

const API_URL = 'http://localhost:3001';

// Monta uma página como a API devolve, com os campos de paginação coerentes.
function pagina(
  content: PageBackendResponseDTO['content'],
  extra: Partial<PageBackendResponseDTO> = {},
): PageBackendResponseDTO {
  return {
    content,
    totalElements: content.length,
    totalPages: 1,
    size: 5,
    number: 0,
    first: true,
    last: true,
    empty: content.length === 0,
    numberOfElements: content.length,
    ...extra,
  };
}

describe('BackendList', () => {
  let fixture: ComponentFixture<BackendList>;
  let httpTesting: HttpTestingController;
  let element: HTMLElement;

  const pedidoDePagina = (page: number) =>
    httpTesting.expectOne(
      (req) =>
        req.url === `${API_URL}/v1/backends` &&
        req.params.get('page') === String(page) &&
        req.params.get('size') === '5',
    );

  const botao = (texto: string) =>
    [...element.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes(texto),
    )!;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [BackendList],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BackendList);
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('mostra o carregando enquanto espera a API', () => {
    expect(element.querySelector('mat-progress-bar')).not.toBeNull();
    expect(element.querySelector('table')).toBeNull();

    pedidoDePagina(0).flush(pagina([]));
  });

  it('renderiza uma linha por backend com nome, ambiente, status e versão', async () => {
    pedidoDePagina(0).flush(
      pagina([
        {
          id: 1,
          nome: 'Backend Pagamentos',
          apiNumero: 'API-001',
          ambiente: 'PRD',
          status: 'UP',
          versao: '1.0.0',
        },
        {
          id: 2,
          nome: 'Backend Cadastro',
          apiNumero: 'API-002',
          ambiente: 'HML',
          status: 'DOWN',
          versao: '2.1.0',
        },
      ]),
    );
    await fixture.whenStable();

    const linhas = element.querySelectorAll('tbody tr');
    expect(linhas.length).toBe(2);
    // A 6ª coluna é "Ações" (botões); aqui só os dados.
    const celulas = [...linhas[1].querySelectorAll('td')]
      .slice(0, 5)
      .map((td) => td.textContent?.trim());
    expect(celulas).toEqual(['Backend Cadastro', 'API-002', 'HML', 'DOWN', '2.1.0']);
    expect(element.querySelector('mat-progress-bar')).toBeNull();
  });

  it('mostra o valor de apiNumero na tela', async () => {
    pedidoDePagina(0).flush(pagina([{ id: 1, nome: 'Backend Pagamentos', apiNumero: 'API-001' }]));
    await fixture.whenStable();

    expect(element.querySelector('tbody')?.textContent).toContain('API-001');
  });

  it('mostra um traço quando o campo não vem na resposta', async () => {
    pedidoDePagina(0).flush(pagina([{ id: 1, nome: 'Sem detalhes' }]));
    await fixture.whenStable();

    const celulas = [...element.querySelectorAll('tbody td')]
      .slice(0, 5)
      .map((td) => td.textContent?.trim());
    expect(celulas).toEqual(['Sem detalhes', '—', '—', '—', '—']);
  });

  it('avisa quando não há backends', async () => {
    pedidoDePagina(0).flush(pagina([]));
    await fixture.whenStable();

    expect(element.querySelector('table')).toBeNull();
    expect(element.textContent).toContain('Nenhum backend encontrado');
  });

  it('mostra um erro e permite tentar de novo', async () => {
    pedidoDePagina(0).flush(null, { status: 500, statusText: 'Erro interno' });
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Não foi possível carregar os backends',
    );

    botao('Tentar de novo').click();
    pedidoDePagina(0).flush(pagina([{ id: 1, nome: 'Backend Pagamentos' }]));
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(element.querySelectorAll('tbody tr').length).toBe(1);
  });

  describe('botões de ação', () => {
    const rotulo = (texto: string) =>
      element.querySelector<HTMLButtonElement>(`button[aria-label="${texto}"]`)!;
    const dois = pagina([
      { id: 1, nome: 'Backend Pagamentos' },
      { id: 2, nome: 'Backend Cadastro' },
    ]);

    it('avisa o pai ao clicar em Novo backend, Detalhes e Editar', async () => {
      const novo = vi.fn();
      const detalhes = vi.fn();
      const editar = vi.fn();
      fixture.componentInstance.novo.subscribe(novo);
      fixture.componentInstance.detalhes.subscribe(detalhes);
      fixture.componentInstance.editar.subscribe(editar);
      pedidoDePagina(0).flush(dois);
      await fixture.whenStable();

      botao('Novo backend').click();
      rotulo('Detalhes de Backend Cadastro').click();
      rotulo('Editar Backend Pagamentos').click();

      expect(novo).toHaveBeenCalledTimes(1);
      expect(detalhes).toHaveBeenCalledWith(2);
      expect(editar).toHaveBeenCalledWith(1);
    });

    it('Excluir pede confirmação, envia DELETE e recarrega a página atual', async () => {
      const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
      pedidoDePagina(0).flush(dois);
      await fixture.whenStable();

      rotulo('Excluir Backend Pagamentos').click();
      const pedido = httpTesting.expectOne(`${API_URL}/v1/backends/1`);
      expect(pedido.request.method).toBe('DELETE');
      pedido.flush(null);
      pedidoDePagina(0).flush(pagina([{ id: 2, nome: 'Backend Cadastro' }]));
      await fixture.whenStable();

      expect(confirmar).toHaveBeenCalledWith('Excluir o backend "Backend Pagamentos"?');
      expect(element.querySelectorAll('tbody tr').length).toBe(1);
      expect(element.querySelector('tbody')?.textContent).toContain('Backend Cadastro');
    });

    it('não chama a API se o usuário cancelar a confirmação', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(false);
      pedidoDePagina(0).flush(dois);
      await fixture.whenStable();

      rotulo('Excluir Backend Pagamentos').click();

      httpTesting.expectNone(`${API_URL}/v1/backends/1`);
      expect(element.querySelectorAll('tbody tr').length).toBe(2);
    });

    it('mantém a lista e mostra um erro quando a exclusão falha', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      pedidoDePagina(0).flush(dois);
      await fixture.whenStable();

      rotulo('Excluir Backend Pagamentos').click();
      httpTesting
        .expectOne(`${API_URL}/v1/backends/1`)
        .flush(null, { status: 404, statusText: 'Not Found' });
      await fixture.whenStable();

      expect(element.querySelectorAll('tbody tr').length).toBe(2);
      expect(element.querySelector('[role="alert"]')?.textContent).toContain(
        'Não foi possível excluir o backend',
      );
    });

    it('desabilita Editar e Excluir enquanto uma exclusão está em andamento', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      pedidoDePagina(0).flush(dois);
      await fixture.whenStable();

      rotulo('Excluir Backend Pagamentos').click();
      await fixture.whenStable();

      expect(rotulo('Excluir Backend Cadastro').disabled).toBe(true);
      expect(rotulo('Editar Backend Cadastro').disabled).toBe(true);
      httpTesting.expectOne(`${API_URL}/v1/backends/1`).flush(null);
      pedidoDePagina(0).flush(dois);
    });

    it('ao excluir o único item de uma página que não é a primeira, volta uma página', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      pedidoDePagina(0).flush(
        pagina([{ id: 1, nome: 'Backend 1' }], { totalPages: 2, first: true, last: false }),
      );
      await fixture.whenStable();
      botao('Próxima').click();
      pedidoDePagina(1).flush(
        pagina([{ id: 6, nome: 'Backend 6' }], {
          number: 1,
          totalPages: 2,
          first: false,
          last: true,
        }),
      );
      await fixture.whenStable();

      rotulo('Excluir Backend 6').click();
      httpTesting.expectOne(`${API_URL}/v1/backends/6`).flush(null);
      // Sem a volta de página, a lista pediria a página 1 (agora vazia).
      pedidoDePagina(0).flush(pagina([{ id: 1, nome: 'Backend 1' }]));
      await fixture.whenStable();

      expect(element.querySelector('tbody')?.textContent).toContain('Backend 1');
    });
  });

  describe('paginação', () => {
    const primeiraPagina = () =>
      pagina([{ id: 1, nome: 'Backend 1' }], {
        number: 0,
        totalPages: 3,
        first: true,
        last: false,
      });

    it('desabilita Anterior na primeira página', async () => {
      pedidoDePagina(0).flush(primeiraPagina());
      await fixture.whenStable();

      expect(botao('Anterior').disabled).toBe(true);
      expect(botao('Próxima').disabled).toBe(false);
      expect(element.querySelector('nav')?.textContent).toContain('Página 1 de 3');
    });

    it('Próxima pede a página seguinte à API', async () => {
      pedidoDePagina(0).flush(primeiraPagina());
      await fixture.whenStable();

      botao('Próxima').click();
      pedidoDePagina(1).flush(
        pagina([{ id: 2, nome: 'Backend 2' }], {
          number: 1,
          totalPages: 3,
          first: false,
          last: false,
        }),
      );
      await fixture.whenStable();

      expect(element.querySelector('tbody')?.textContent).toContain('Backend 2');
      expect(botao('Anterior').disabled).toBe(false);
      expect(element.querySelector('nav')?.textContent).toContain('Página 2 de 3');
    });

    it('Anterior volta uma página e Próxima fica desabilitada na última', async () => {
      pedidoDePagina(0).flush(primeiraPagina());
      await fixture.whenStable();
      botao('Próxima').click();
      pedidoDePagina(1).flush(
        pagina([{ id: 2, nome: 'Backend 2' }], {
          number: 1,
          totalPages: 2,
          first: false,
          last: true,
        }),
      );
      await fixture.whenStable();

      expect(botao('Próxima').disabled).toBe(true);

      botao('Anterior').click();
      pedidoDePagina(0).flush(primeiraPagina());
      await fixture.whenStable();

      expect(element.querySelector('tbody')?.textContent).toContain('Backend 1');
    });
  });
});
