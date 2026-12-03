import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { App } from './app';
import { BackendForm } from './features/backends/backend-form';
import { GatewayForm } from './features/gateways/gateway-form';

const API_URL = 'http://localhost:3001';

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let httpTesting: HttpTestingController;
  let shadowRoot: ShadowRoot;

  const gateways = [
    { id: 1, nome: 'Gateway Pagamentos', ativo: true },
    { id: 2, nome: 'Gateway Cadastro', ativo: false },
  ];
  const paginaVazia = {
    content: [],
    totalElements: 0,
    totalPages: 0,
    size: 5,
    number: 0,
    first: true,
    last: true,
    empty: true,
    numberOfElements: 0,
  };

  const botaoDoMenu = (texto: string) =>
    [...shadowRoot.querySelectorAll<HTMLButtonElement>('nav button')].find(
      (b) => b.textContent?.trim() === texto,
    )!;
  const botao = (texto: string) =>
    [...shadowRoot.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes(texto),
    )!;

  // O jsdom dispara `hashchange` de forma assíncrona (depois da atribuição). Esta função devolve
  // uma promessa que termina quando o evento chegar. Só use quando o hash realmente vai mudar.
  const aguardarHashchange = () =>
    new Promise<void>((resolve) =>
      window.addEventListener('hashchange', () => resolve(), { once: true }),
    );

  // Executa uma ação que muda o hash, espera o evento e deixa o Angular terminar de desenhar.
  async function mudarHash(acao: () => void): Promise<void> {
    const mudou = aguardarHashchange();
    acao();
    await mudou;
    await fixture.whenStable();
  }

  // Zera o hash e espera o evento, para o hash de um teste não vazar para o seguinte.
  async function zerarHash(): Promise<void> {
    if (window.location.hash !== '') {
      const mudou = aguardarHashchange();
      window.location.hash = '';
      await mudou;
    }
  }

  // Abre o módulo já com um hash (deep link) e espera a primeira renderização.
  async function abrir(hash = ''): Promise<void> {
    if (hash !== '') {
      const mudou = aguardarHashchange();
      window.location.hash = hash;
      await mudou;
    }
    fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    shadowRoot = (fixture.nativeElement as HTMLElement).shadowRoot!;
  }

  // Responde ao que o formulário pede ao abrir: backends, provedores e, na edição, o gateway.
  async function responderAoFormulario(gateway?: unknown): Promise<void> {
    httpTesting.expectOne((req) => req.url === `${API_URL}/v1/backends`).flush(paginaVazia);
    if (gateway) {
      httpTesting
        .expectOne(`${API_URL}/v1/gateways/${(gateway as { id: number }).id}`)
        .flush(gateway);
    } else {
      httpTesting.expectOne(`${API_URL}/plugins`).flush([]);
    }
    await fixture.whenStable();
  }

  // Os pedidos que cada tela de detalhe faz ao abrir (cada indicador pede o seu).
  const pedidosDoDetalhe = {
    gateways: ['', '/status', '/versao', '/endpoints/contagem', '/pipelines'],
    backends: ['', '/status', '/versao', '/db/status', '/apis/contagem', '/statuspipe'],
  };

  // Responde a todos os pedidos de uma tela de detalhe com corpos mínimos.
  async function responderAoDetalhe(tipo: 'gateways' | 'backends', id: number): Promise<void> {
    for (const caminho of pedidosDoDetalhe[tipo]) {
      let corpo: object | string = { id, nome: `Item ${id}` };
      if (caminho === '/pipelines') {
        corpo = [];
      } else if (tipo === 'backends' && caminho === '/versao') {
        // No backend a versão é texto puro, não JSON.
        corpo = '1.0.0';
      }
      httpTesting.expectOne(`${API_URL}/v1/${tipo}/${id}${caminho}`).flush(corpo);
    }
    await fixture.whenStable();
  }

  const titulo = () => shadowRoot.querySelector('h2')!;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    await zerarHash();
  });

  afterEach(async () => {
    await zerarHash();
  });

  it('should create the app', async () => {
    await abrir();
    expect(fixture.componentInstance).toBeTruthy();
    httpTesting.expectOne(`${API_URL}/v1/gateways`).flush([]);
  });

  it('mostra o título, o menu e a lista de gateways', async () => {
    await abrir();
    httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
    await fixture.whenStable();

    expect(shadowRoot.querySelectorAll('h1').length).toBe(1);
    expect(shadowRoot.querySelector('h1')?.textContent).toContain('API Center');
    expect(
      [...shadowRoot.querySelectorAll('nav button')].map((b) => b.textContent?.trim()),
    ).toEqual(['Gateways', 'Backends']);
    expect(botaoDoMenu('Gateways').getAttribute('aria-current')).toBe('page');
    expect(shadowRoot.querySelector('app-gateway-list')).not.toBeNull();
    expect(shadowRoot.querySelectorAll('tbody tr').length).toBe(2);
  });

  it('troca para a lista de backends pelo menu e volta para a de gateways', async () => {
    await abrir();
    httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
    await fixture.whenStable();

    await mudarHash(() => botaoDoMenu('Backends').click());
    expect(window.location.hash).toBe('#/backends');
    httpTesting.expectOne((req) => req.url === `${API_URL}/v1/backends`).flush(paginaVazia);
    await fixture.whenStable();

    expect(shadowRoot.querySelector('app-backend-list')).not.toBeNull();
    expect(shadowRoot.querySelector('app-gateway-list')).toBeNull();
    expect(botaoDoMenu('Backends').getAttribute('aria-current')).toBe('page');
    expect(botaoDoMenu('Gateways').getAttribute('aria-current')).toBeNull();

    await mudarHash(() => botaoDoMenu('Gateways').click());
    expect(window.location.hash).toBe('#/gateways');
    httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
    await fixture.whenStable();

    expect(shadowRoot.querySelector('app-gateway-list')).not.toBeNull();
    expect(shadowRoot.querySelector('app-backend-list')).toBeNull();
  });

  it('Novo gateway abre o formulário vazio e Cancelar retorna à lista', async () => {
    await abrir();
    httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
    await fixture.whenStable();

    await mudarHash(() => botao('Novo gateway').click());
    expect(window.location.hash).toBe('#/gateways/novo');
    await responderAoFormulario();

    expect(shadowRoot.querySelector('app-gateway-list')).toBeNull();
    expect(shadowRoot.querySelector('app-gateway-form')).not.toBeNull();
    expect(shadowRoot.querySelector('.gateway-form__title')?.textContent).toContain('Novo gateway');
    httpTesting.expectNone(`${API_URL}/v1/gateways/1`);

    await mudarHash(() => botao('Cancelar').click());
    expect(window.location.hash).toBe('#/gateways');
    httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
    await fixture.whenStable();

    expect(shadowRoot.querySelector('app-gateway-list')).not.toBeNull();
    expect(shadowRoot.querySelector('app-gateway-form')).toBeNull();
  });

  it('Editar abre o formulário com os dados do gateway escolhido', async () => {
    await abrir();
    httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
    await fixture.whenStable();

    await mudarHash(() =>
      shadowRoot
        .querySelector<HTMLButtonElement>('button[aria-label="Editar Gateway Cadastro"]')!
        .click(),
    );
    expect(window.location.hash).toBe('#/gateways/2/editar');
    await responderAoFormulario({ ...gateways[1], backendIds: [] });

    expect(shadowRoot.querySelector('.gateway-form__title')?.textContent).toContain(
      'Editar gateway',
    );
    expect(shadowRoot.querySelector<HTMLInputElement>('input[formcontrolname="nome"]')?.value).toBe(
      'Gateway Cadastro',
    );
  });

  it('salvar um gateway novo volta para a lista', async () => {
    await abrir();
    httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
    await fixture.whenStable();

    await mudarHash(() => botao('Novo gateway').click());
    await responderAoFormulario();

    const form = fixture.debugElement.query(By.directive(GatewayForm)).componentInstance;
    form.form.patchValue({ nome: 'Novo', contextPath: '/novo', backendIds: [1] });
    await mudarHash(() => {
      botao('Salvar').click();
      httpTesting.expectOne(`${API_URL}/v1/gateways`).flush({ id: 9, nome: 'Novo' });
    });
    expect(window.location.hash).toBe('#/gateways');
    httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
    await fixture.whenStable();

    expect(shadowRoot.querySelector('app-gateway-list')).not.toBeNull();
  });

  describe('telas de detalhe e de backend', () => {
    it('Detalhes na lista de gateways abre o detalhe do gateway e o menu continua em Gateways', async () => {
      await abrir();
      httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
      await fixture.whenStable();

      await mudarHash(() =>
        shadowRoot
          .querySelector<HTMLButtonElement>('button[aria-label="Detalhes de Gateway Cadastro"]')!
          .click(),
      );
      expect(window.location.hash).toBe('#/gateways/2');
      await responderAoDetalhe('gateways', 2);

      expect(shadowRoot.querySelector('app-gateway-detail')).not.toBeNull();
      expect(shadowRoot.querySelector('app-gateway-list')).toBeNull();
      expect(titulo().textContent).toContain('Detalhe do gateway');
      expect(botaoDoMenu('Gateways').getAttribute('aria-current')).toBe('page');
      expect(botaoDoMenu('Backends').getAttribute('aria-current')).toBeNull();
    });

    it('Voltar, no detalhe do gateway, leva à lista de gateways', async () => {
      await abrir('#/gateways/2');
      await responderAoDetalhe('gateways', 2);

      await mudarHash(() => botao('Voltar').click());
      expect(window.location.hash).toBe('#/gateways');
      httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
      await fixture.whenStable();

      expect(shadowRoot.querySelector('app-gateway-list')).not.toBeNull();
      expect(shadowRoot.querySelector('app-gateway-detail')).toBeNull();
    });

    it('Novo backend abre o formulário vazio, com o menu em Backends, e Cancelar volta à lista', async () => {
      await abrir('#/backends');
      httpTesting.expectOne((req) => req.url === `${API_URL}/v1/backends`).flush(paginaVazia);
      await fixture.whenStable();

      await mudarHash(() => botao('Novo backend').click());
      expect(window.location.hash).toBe('#/backends/novo');
      await fixture.whenStable();

      expect(shadowRoot.querySelector('app-backend-form')).not.toBeNull();
      expect(shadowRoot.querySelector('app-backend-list')).toBeNull();
      expect(titulo().textContent).toContain('Novo backend');
      expect(botaoDoMenu('Backends').getAttribute('aria-current')).toBe('page');
      expect(botaoDoMenu('Gateways').getAttribute('aria-current')).toBeNull();

      await mudarHash(() => botao('Cancelar').click());
      expect(window.location.hash).toBe('#/backends');
      httpTesting.expectOne((req) => req.url === `${API_URL}/v1/backends`).flush(paginaVazia);
      await fixture.whenStable();

      expect(shadowRoot.querySelector('app-backend-list')).not.toBeNull();
    });

    it('Detalhes e Editar na lista de backends abrem as telas certas', async () => {
      const umBackend = {
        ...paginaVazia,
        content: [{ id: 3, nome: 'Backend Clientes' }],
        empty: false,
      };
      await abrir('#/backends');
      httpTesting.expectOne((req) => req.url === `${API_URL}/v1/backends`).flush(umBackend);
      await fixture.whenStable();

      await mudarHash(() =>
        shadowRoot
          .querySelector<HTMLButtonElement>('button[aria-label="Editar Backend Clientes"]')!
          .click(),
      );
      expect(window.location.hash).toBe('#/backends/3/editar');
      httpTesting.expectOne(`${API_URL}/v1/backends/3`).flush({ id: 3, nome: 'Backend Clientes' });
      await fixture.whenStable();
      expect(titulo().textContent).toContain('Editar backend');
      expect(botaoDoMenu('Backends').getAttribute('aria-current')).toBe('page');

      await mudarHash(() => window.history.back());
      httpTesting.expectOne((req) => req.url === `${API_URL}/v1/backends`).flush(umBackend);
      await fixture.whenStable();

      await mudarHash(() =>
        shadowRoot
          .querySelector<HTMLButtonElement>('button[aria-label="Detalhes de Backend Clientes"]')!
          .click(),
      );
      expect(window.location.hash).toBe('#/backends/3');
      await responderAoDetalhe('backends', 3);

      expect(shadowRoot.querySelector('app-backend-detail')).not.toBeNull();
      expect(botaoDoMenu('Backends').getAttribute('aria-current')).toBe('page');
    });

    it('Editar, no detalhe do backend, abre o formulário de edição daquele backend', async () => {
      await abrir('#/backends/3');
      await responderAoDetalhe('backends', 3);

      await mudarHash(() => botao('Editar').click());
      expect(window.location.hash).toBe('#/backends/3/editar');
      httpTesting.expectOne(`${API_URL}/v1/backends/3`).flush({ id: 3, nome: 'Backend Clientes' });
      await fixture.whenStable();

      const form = fixture.debugElement.query(By.directive(BackendForm)).componentInstance;
      expect(form.id()).toBe(3);
      expect(
        shadowRoot.querySelector<HTMLInputElement>('input[formcontrolname="nome"]')?.value,
      ).toBe('Backend Clientes');
    });

    it('excluir no detalhe do backend volta para a lista de backends', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      await abrir('#/backends/3');
      await responderAoDetalhe('backends', 3);

      await mudarHash(() => {
        botao('Excluir').click();
        httpTesting.expectOne(`${API_URL}/v1/backends/3`).flush(null);
      });
      expect(window.location.hash).toBe('#/backends');
      httpTesting.expectOne((req) => req.url === `${API_URL}/v1/backends`).flush(paginaVazia);
      await fixture.whenStable();

      expect(shadowRoot.querySelector('app-backend-list')).not.toBeNull();
      expect(shadowRoot.querySelector('app-backend-detail')).toBeNull();
      vi.restoreAllMocks();
    });

    it('o link de um backend, no status do gateway, abre o detalhe daquele backend', async () => {
      await abrir('#/gateways/1');
      for (const caminho of pedidosDoDetalhe.gateways) {
        const corpo =
          caminho === '/status'
            ? {
                gatewayId: 1,
                backends: [{ backendId: 7, nome: 'Backend Sete', ultimoStatus: 'UP' }],
              }
            : caminho === '/pipelines'
              ? []
              : { id: 1, nome: 'Gateway 1' };
        httpTesting.expectOne(`${API_URL}/v1/gateways/1${caminho}`).flush(corpo);
      }
      await fixture.whenStable();

      const link = shadowRoot.querySelector<HTMLAnchorElement>('a[href="#/backends/7"]')!;
      expect(link.textContent).toContain('Backend Sete');
      await mudarHash(() => link.click());
      expect(window.location.hash).toBe('#/backends/7');
      await responderAoDetalhe('backends', 7);

      expect(shadowRoot.querySelector('app-backend-detail')).not.toBeNull();
      expect(botaoDoMenu('Backends').getAttribute('aria-current')).toBe('page');
    });
  });

  describe('deep link das telas novas', () => {
    it('#/gateways/2 abre o detalhe do gateway direto, com o menu em Gateways', async () => {
      await abrir('#/gateways/2');
      httpTesting.expectNone(`${API_URL}/v1/gateways`);
      await responderAoDetalhe('gateways', 2);

      expect(shadowRoot.querySelector('app-gateway-detail')).not.toBeNull();
      expect(botaoDoMenu('Gateways').getAttribute('aria-current')).toBe('page');
    });

    it('#/backends/3 abre o detalhe do backend direto, com o menu em Backends', async () => {
      await abrir('#/backends/3');
      httpTesting.expectNone((req) => req.url === `${API_URL}/v1/backends`);
      await responderAoDetalhe('backends', 3);

      expect(shadowRoot.querySelector('app-backend-detail')).not.toBeNull();
      expect(botaoDoMenu('Backends').getAttribute('aria-current')).toBe('page');
      expect(botaoDoMenu('Gateways').getAttribute('aria-current')).toBeNull();
    });

    it('#/backends/novo abre o formulário de backend novo, com o menu em Backends', async () => {
      await abrir('#/backends/novo');
      await fixture.whenStable();

      expect(titulo().textContent).toContain('Novo backend');
      expect(botaoDoMenu('Backends').getAttribute('aria-current')).toBe('page');
    });

    it('#/backends/3/editar abre o formulário de edição, com o id e o menu em Backends', async () => {
      await abrir('#/backends/3/editar');
      httpTesting.expectOne(`${API_URL}/v1/backends/3`).flush({ id: 3, nome: 'Backend Clientes' });
      await fixture.whenStable();

      const form = fixture.debugElement.query(By.directive(BackendForm)).componentInstance;
      expect(form.id()).toBe(3);
      expect(titulo().textContent).toContain('Editar backend');
      expect(botaoDoMenu('Backends').getAttribute('aria-current')).toBe('page');
    });

    it('ids inválidos nos hashes novos mostram a lista de gateways', async () => {
      for (const hash of ['#/gateways/0', '#/backends/abc', '#/backends/0/editar']) {
        await abrir(hash);
        httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
        await fixture.whenStable();

        expect(shadowRoot.querySelector('app-gateway-list'), hash).not.toBeNull();
        expect(botaoDoMenu('Gateways').getAttribute('aria-current')).toBe('page');
        fixture.destroy();
        await zerarHash();
      }
    });

    it('trocar o id no hash (de #/backends/3 para #/backends/4) recarrega o detalhe', async () => {
      await abrir('#/backends/3');
      await responderAoDetalhe('backends', 3);

      await mudarHash(() => (window.location.hash = '#/backends/4'));
      // Sem o @for com track id, o detalhe seria reaproveitado e não pediria o backend 4.
      await responderAoDetalhe('backends', 4);

      expect(shadowRoot.querySelector('app-backend-detail')).not.toBeNull();
      expect(shadowRoot.querySelector('app-backend-detail dl')?.textContent).toContain('Item 4');
    });

    it('trocar o id no hash (de #/gateways/2 para #/gateways/1) recarrega o detalhe do gateway', async () => {
      await abrir('#/gateways/2');
      await responderAoDetalhe('gateways', 2);

      await mudarHash(() => (window.location.hash = '#/gateways/1'));
      await responderAoDetalhe('gateways', 1);

      expect(shadowRoot.querySelector('app-gateway-detail dl')?.textContent).toContain('Item 1');
    });

    it('trocar o id no hash (de #/backends/3/editar para #/backends/4/editar) recarrega o formulário', async () => {
      await abrir('#/backends/3/editar');
      httpTesting.expectOne(`${API_URL}/v1/backends/3`).flush({ id: 3, nome: 'Backend Clientes' });
      await fixture.whenStable();

      await mudarHash(() => (window.location.hash = '#/backends/4/editar'));
      httpTesting.expectOne(`${API_URL}/v1/backends/4`).flush({ id: 4, nome: 'Backend Quatro' });
      await fixture.whenStable();

      expect(
        shadowRoot.querySelector<HTMLInputElement>('input[formcontrolname="nome"]')?.value,
      ).toBe('Backend Quatro');
    });

    it('do detalhe para um hash inválido, mostra a lista de gateways', async () => {
      await abrir('#/backends/3');
      await responderAoDetalhe('backends', 3);

      await mudarHash(() => (window.location.hash = '#/backends/abc'));
      httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
      await fixture.whenStable();

      expect(shadowRoot.querySelector('app-gateway-list')).not.toBeNull();
      expect(shadowRoot.querySelector('app-backend-detail')).toBeNull();
    });
  });

  describe('foco ao trocar de tela', () => {
    it('ao abrir o módulo (deep link), não rouba o foco', async () => {
      await abrir('#/gateways/2');
      await responderAoDetalhe('gateways', 2);

      expect(shadowRoot.activeElement).toBeNull();
    });

    it('trocar de tela pelo menu move o foco para o título da tela nova', async () => {
      await abrir();
      httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
      await fixture.whenStable();
      expect(shadowRoot.activeElement).toBeNull();

      await mudarHash(() => botaoDoMenu('Backends').click());
      httpTesting.expectOne((req) => req.url === `${API_URL}/v1/backends`).flush(paginaVazia);
      await fixture.whenStable();

      expect(titulo().textContent).toContain('Backends');
      expect(shadowRoot.activeElement).toBe(titulo());
    });

    it('chegar a uma tela que abre com @defer também move o foco para o título', async () => {
      await abrir();
      httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
      await fixture.whenStable();

      await mudarHash(() =>
        shadowRoot
          .querySelector<HTMLButtonElement>('button[aria-label="Detalhes de Gateway Cadastro"]')!
          .click(),
      );
      await responderAoDetalhe('gateways', 2);

      expect(titulo().textContent).toContain('Detalhe do gateway');
      expect(shadowRoot.activeElement).toBe(titulo());
    });

    it('o botão voltar do navegador também move o foco para o título', async () => {
      await abrir();
      httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
      await fixture.whenStable();
      await mudarHash(() => botao('Novo gateway').click());
      await responderAoFormulario();

      await mudarHash(() => window.history.back());
      httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
      await fixture.whenStable();

      expect(shadowRoot.activeElement).toBe(titulo());
      expect(titulo().textContent).toContain('Gateways');
    });

    it('atualizar um indicador (sem trocar de tela) não mexe no foco', async () => {
      await abrir('#/backends/3');
      await responderAoDetalhe('backends', 3);

      const atualizar = shadowRoot.querySelector<HTMLButtonElement>(
        'button[aria-label="Atualizar versão"]',
      )!;
      atualizar.focus();
      atualizar.click();
      httpTesting.expectOne(`${API_URL}/v1/backends/3/versao`).flush('1.0.1');
      await fixture.whenStable();

      expect(shadowRoot.activeElement).not.toBe(titulo());
    });
  });

  describe('deep link pelo hash', () => {
    it('abrir com #/gateways/2/editar abre o formulário de edição direto, com o id', async () => {
      await abrir('#/gateways/2/editar');

      // Não pediu a lista de gateways: foi direto ao formulário.
      httpTesting.expectNone(`${API_URL}/v1/gateways`);
      await responderAoFormulario({ ...gateways[1], backendIds: [] });

      const form = fixture.debugElement.query(By.directive(GatewayForm)).componentInstance;
      expect(form.id()).toBe(2);
      expect(shadowRoot.querySelector('.gateway-form__title')?.textContent).toContain(
        'Editar gateway',
      );
      expect(
        shadowRoot.querySelector<HTMLInputElement>('input[formcontrolname="nome"]')?.value,
      ).toBe('Gateway Cadastro');
    });

    it('abrir com #/gateways/novo abre o formulário de novo gateway', async () => {
      await abrir('#/gateways/novo');
      await responderAoFormulario();

      expect(shadowRoot.querySelector('.gateway-form__title')?.textContent).toContain(
        'Novo gateway',
      );
    });

    it('abrir com #/backends abre a lista de backends', async () => {
      await abrir('#/backends');
      httpTesting.expectOne((req) => req.url === `${API_URL}/v1/backends`).flush(paginaVazia);
      await fixture.whenStable();

      expect(shadowRoot.querySelector('app-backend-list')).not.toBeNull();
      expect(botaoDoMenu('Backends').getAttribute('aria-current')).toBe('page');
    });

    it('hash inválido mostra a lista de gateways e não mexe na URL', async () => {
      await abrir('#/gateways/abc/editar');
      httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
      await fixture.whenStable();

      expect(shadowRoot.querySelector('app-gateway-list')).not.toBeNull();
      expect(shadowRoot.querySelector('app-gateway-form')).toBeNull();
      expect(window.location.hash).toBe('#/gateways/abc/editar');
    });

    it('id zero no hash mostra a lista de gateways', async () => {
      await abrir('#/gateways/0/editar');
      httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
      await fixture.whenStable();

      expect(shadowRoot.querySelector('app-gateway-list')).not.toBeNull();
    });

    it('com hash inválido, clicar em Gateways escreve #/gateways', async () => {
      await abrir('#/qualquer-coisa');
      httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
      await fixture.whenStable();

      await mudarHash(() => botaoDoMenu('Gateways').click());
      expect(window.location.hash).toBe('#/gateways');
      expect(shadowRoot.querySelector('app-gateway-list')).not.toBeNull();
    });

    it('clicar na tela em que já está (mesmo hash, sem evento) mantém a tela', async () => {
      await abrir('#/gateways');
      httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
      await fixture.whenStable();

      botaoDoMenu('Gateways').click();
      await fixture.whenStable();

      expect(window.location.hash).toBe('#/gateways');
      expect(shadowRoot.querySelector('app-gateway-list')).not.toBeNull();
      expect(botaoDoMenu('Gateways').getAttribute('aria-current')).toBe('page');
    });

    it('mudar o hash (hashchange) troca a tela', async () => {
      await abrir();
      httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
      await fixture.whenStable();

      await mudarHash(() => (window.location.hash = '#/backends'));
      httpTesting.expectOne((req) => req.url === `${API_URL}/v1/backends`).flush(paginaVazia);
      await fixture.whenStable();

      expect(shadowRoot.querySelector('app-backend-list')).not.toBeNull();
    });

    it('um evento hashchange disparado à mão relê o hash', async () => {
      await abrir();
      httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
      await fixture.whenStable();

      // replaceState muda o hash sem disparar evento; o evento vem do dispatchEvent.
      window.history.replaceState(null, '', '#/backends');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
      await fixture.whenStable();
      httpTesting.expectOne((req) => req.url === `${API_URL}/v1/backends`).flush(paginaVazia);
      await fixture.whenStable();

      expect(shadowRoot.querySelector('app-backend-list')).not.toBeNull();
    });

    it('o botão voltar do navegador (history.back) volta para a tela anterior', async () => {
      await abrir();
      httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
      await fixture.whenStable();

      await mudarHash(() => botao('Novo gateway').click());
      await responderAoFormulario();
      expect(shadowRoot.querySelector('app-gateway-form')).not.toBeNull();

      await mudarHash(() => window.history.back());
      httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
      await fixture.whenStable();

      expect(shadowRoot.querySelector('app-gateway-list')).not.toBeNull();
      expect(shadowRoot.querySelector('app-gateway-form')).toBeNull();
    });

    it('trocar o id no hash (de #/gateways/2/editar para #/gateways/1/editar) recarrega o formulário', async () => {
      await abrir('#/gateways/2/editar');
      await responderAoFormulario({ ...gateways[1], backendIds: [] });
      expect(
        shadowRoot.querySelector<HTMLInputElement>('input[formcontrolname="nome"]')?.value,
      ).toBe('Gateway Cadastro');

      await mudarHash(() => (window.location.hash = '#/gateways/1/editar'));
      await responderAoFormulario({ ...gateways[0], backendIds: [] });

      expect(
        shadowRoot.querySelector<HTMLInputElement>('input[formcontrolname="nome"]')?.value,
      ).toBe('Gateway Pagamentos');
    });

    it('gateway do deep link inexistente mostra o erro, e Voltar leva à lista com o hash atualizado', async () => {
      await abrir('#/gateways/99/editar');
      httpTesting.expectOne((req) => req.url === `${API_URL}/v1/backends`).flush(paginaVazia);
      httpTesting
        .expectOne(`${API_URL}/v1/gateways/99`)
        .flush(null, { status: 404, statusText: 'Not Found' });
      await fixture.whenStable();

      expect(shadowRoot.textContent).toContain('Não foi possível carregar o gateway');

      await mudarHash(() => botao('Voltar').click());
      expect(window.location.hash).toBe('#/gateways');
      httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
      await fixture.whenStable();

      expect(shadowRoot.querySelector('app-gateway-list')).not.toBeNull();
    });

    it('depois de destruído, o App não reage mais ao hashchange', async () => {
      await abrir();
      httpTesting.expectOne(`${API_URL}/v1/gateways`).flush(gateways);
      await fixture.whenStable();
      fixture.destroy();

      const mudou = aguardarHashchange();
      window.location.hash = '#/backends';
      await mudou;

      httpTesting.expectNone((req) => req.url === `${API_URL}/v1/backends`);
    });
  });
});
