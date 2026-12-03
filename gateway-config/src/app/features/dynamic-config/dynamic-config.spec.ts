import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DynamicConfig } from './dynamic-config';

const API_URL = 'http://localhost:3001';

describe('DynamicConfig', () => {
  let fixture: ComponentFixture<DynamicConfig>;
  let httpTesting: HttpTestingController;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DynamicConfig],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DynamicConfig);
    element = fixture.nativeElement;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('mostra os provedores recebidos da API', async () => {
    await fixture.whenStable();

    httpTesting.expectOne(`${API_URL}/plugins`).flush([
      { id: 'kong', name: 'Kong' },
      { id: '3scale', name: '3scale' },
    ]);
    await fixture.whenStable();

    const buttons = element.querySelectorAll('button');
    expect(buttons.length).toBe(2);
    expect(buttons[0].textContent).toContain('Kong');
    expect(buttons[1].textContent).toContain('3scale');
  });

  it('mostra um erro quando a lista de provedores falha', async () => {
    await fixture.whenStable();

    httpTesting
      .expectOne(`${API_URL}/plugins`)
      .flush(null, { status: 500, statusText: 'Erro interno' });
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Não foi possível carregar os provedores',
    );
  });
  describe('ao selecionar um provedor', () => {
    const kongUrl = `${API_URL}/plugins/kong/attributes`;
    const threeScaleUrl = `${API_URL}/plugins/3scale/attributes`;

    const kongAttributes = [
      { name: 'endpoint', type: 'url', values: [], default: '' },
      {
        name: 'environment',
        type: 'select',
        values: ['development', 'production'],
        default: 'development',
      },
    ];
    const threeScaleAttributes = [{ name: 'adminPortal', type: 'url', values: [], default: '' }];

    const pluginButton = (index: number) =>
      element.querySelectorAll<HTMLButtonElement>('mat-action-list button')[index];

    beforeEach(async () => {
      await fixture.whenStable();
      httpTesting.expectOne(`${API_URL}/plugins`).flush([
        { id: 'kong', name: 'Kong' },
        { id: '3scale', name: '3scale' },
      ]);
      await fixture.whenStable();
    });

    it('desenha os campos a partir dos metadados', async () => {
      pluginButton(0).click();
      httpTesting.expectOne(kongUrl).flush({ attributes: kongAttributes });
      await fixture.whenStable();

      const labels = [...element.querySelectorAll('mat-label')].map((label) => label.textContent);
      expect(labels).toEqual(['endpoint', 'environment']);
      expect(element.querySelector('input')?.type).toBe('url');
      expect(element.querySelector('mat-select')?.textContent).toContain('development');
    });

    it('ao trocar de provedor, mostra novos campos e descarta os valores anteriores', async () => {
      pluginButton(0).click();
      httpTesting.expectOne(kongUrl).flush({ attributes: kongAttributes });
      await fixture.whenStable();

      const input = element.querySelector('input') as HTMLInputElement;
      input.value = 'https://kong.exemplo.local';
      input.dispatchEvent(new Event('input'));

      pluginButton(1).click();
      httpTesting.expectOne(threeScaleUrl).flush({ attributes: threeScaleAttributes });
      await fixture.whenStable();

      const labels = [...element.querySelectorAll('mat-label')].map((label) => label.textContent);
      expect(labels).toEqual(['adminPortal']);

      pluginButton(0).click();
      httpTesting.expectOne(kongUrl).flush({ attributes: kongAttributes });
      await fixture.whenStable();

      expect(element.querySelector('input')?.value).toBe('');
    });

    it('considera apenas a resposta do ultimo provedor selecionado', async () => {
      pluginButton(0).click();
      const kongRequest = httpTesting.expectOne(kongUrl);

      pluginButton(1).click();
      httpTesting.expectOne(threeScaleUrl).flush({ attributes: threeScaleAttributes });
      await fixture.whenStable();

      expect(kongRequest.cancelled).toBe(true);
      expect(element.querySelector('mat-label')?.textContent).toBe('adminPortal');
    });

    it('avisa sobre um tipo desconhecido e mantem os demais campos', async () => {
      pluginButton(0).click();
      httpTesting.expectOne(kongUrl).flush({
        attributes: [
          ...kongAttributes,
          { name: 'retries', type: 'number', values: [], default: '3' },
        ],
      });
      await fixture.whenStable();

      expect(element.querySelector('[role="alert"]')?.textContent).toContain('"number"');
      expect(element.querySelectorAll('mat-form-field').length).toBe(2);
    });

    it('permite tentar de novo depois de um erro', async () => {
      pluginButton(0).click();
      httpTesting.expectOne(kongUrl).flush(null, { status: 500, statusText: 'Erro interno' });
      await fixture.whenStable();

      expect(element.querySelector('[role="alert"]')?.textContent).toContain(
        'Não foi possível carregar os atributos',
      );

      pluginButton(0).click();
      httpTesting.expectOne(kongUrl).flush({ attributes: kongAttributes });
      await fixture.whenStable();

      expect(element.querySelector('[role="alert"]')).toBeNull();
      expect(element.querySelectorAll('mat-form-field').length).toBe(2);
    });

    it('destaca o provedor selecionado', async () => {
      pluginButton(0).click();
      httpTesting.expectOne(kongUrl).flush({ attributes: kongAttributes });
      await fixture.whenStable();

      const selectedClass = 'dynamic-config__plugin--selected';
      expect(pluginButton(0).classList).toContain(selectedClass);
      expect(pluginButton(1).classList).not.toContain(selectedClass);
    });

    it('marca só o provedor selecionado com aria-pressed, para leitores de tela', async () => {
      expect(pluginButton(0).getAttribute('aria-pressed')).toBe('false');
      expect(pluginButton(1).getAttribute('aria-pressed')).toBe('false');

      pluginButton(0).click();
      httpTesting.expectOne(kongUrl).flush({ attributes: kongAttributes });
      await fixture.whenStable();

      expect(pluginButton(0).getAttribute('aria-pressed')).toBe('true');
      expect(pluginButton(1).getAttribute('aria-pressed')).toBe('false');
    });

    it('nao recarrega ao clicar de novo no mesmo provedor', async () => {
      pluginButton(0).click();
      httpTesting.expectOne(kongUrl).flush({ attributes: kongAttributes });
      await fixture.whenStable();

      pluginButton(0).click();

      httpTesting.expectNone(kongUrl);
    });
  });

  describe('quando reaproveitado por outro componente', () => {
    const kongUrl = `${API_URL}/plugins/kong/attributes`;
    const kongAttributes = [
      { name: 'endpoint', type: 'url', values: [], default: '' },
      {
        name: 'environment',
        type: 'select',
        values: ['development', 'production'],
        default: 'development',
      },
    ];
    const plugins = [
      { id: 'kong', name: 'Kong' },
      { id: '3scale', name: '3scale' },
    ];

    const pluginButtons = () =>
      element.querySelectorAll<HTMLButtonElement>('mat-action-list button');

    it('seleciona o provedor inicial sem clique e carrega os campos dele', async () => {
      fixture.componentRef.setInput('pluginInicial', 'kong');
      await fixture.whenStable();

      httpTesting.expectOne(`${API_URL}/plugins`).flush(plugins);
      httpTesting.expectOne(kongUrl).flush({ attributes: kongAttributes });
      await fixture.whenStable();

      expect(fixture.componentInstance.selectedPlugin()?.id).toBe('kong');
      expect(fixture.componentInstance.pronto()).toBe(true);
      expect(element.querySelectorAll('mat-form-field').length).toBe(2);
    });

    it('ignora um provedor inicial que não está na lista', async () => {
      fixture.componentRef.setInput('pluginInicial', 'nao-existe');
      await fixture.whenStable();

      httpTesting.expectOne(`${API_URL}/plugins`).flush(plugins);
      await fixture.whenStable();

      expect(fixture.componentInstance.selectedPlugin()).toBeNull();
      expect(fixture.componentInstance.pronto()).toBe(false);
    });

    it('preenche os campos com os valores iniciais e usa o padrão nos que faltam', async () => {
      fixture.componentRef.setInput('pluginInicial', 'kong');
      fixture.componentRef.setInput('valoresIniciais', { endpoint: 'https://kong.exemplo.local' });
      await fixture.whenStable();

      httpTesting.expectOne(`${API_URL}/plugins`).flush(plugins);
      httpTesting.expectOne(kongUrl).flush({ attributes: kongAttributes });
      await fixture.whenStable();

      expect(fixture.componentInstance.form().getRawValue()).toEqual({
        endpoint: 'https://kong.exemplo.local',
        environment: 'development',
      });
      expect(element.querySelector('input')?.value).toBe('https://kong.exemplo.local');
    });

    it('desabilita a escolha de provedor quando bloqueado', async () => {
      fixture.componentRef.setInput('pluginInicial', 'kong');
      fixture.componentRef.setInput('bloqueado', true);
      await fixture.whenStable();

      httpTesting.expectOne(`${API_URL}/plugins`).flush(plugins);
      httpTesting.expectOne(kongUrl).flush({ attributes: kongAttributes });
      await fixture.whenStable();

      expect(pluginButtons().length).toBe(2);
      expect([...pluginButtons()].every((button) => button.disabled)).toBe(true);

      pluginButtons()[1].click();
      httpTesting.expectNone(`${API_URL}/plugins/3scale/attributes`);
    });

    describe('provedorIndisponivel (modo bloqueado)', () => {
      beforeEach(() => {
        fixture.componentRef.setInput('pluginInicial', 'kong');
        fixture.componentRef.setInput('bloqueado', true);
      });

      it('é falso quando o provedor carrega normalmente', async () => {
        await fixture.whenStable();
        httpTesting.expectOne(`${API_URL}/plugins`).flush(plugins);
        httpTesting.expectOne(kongUrl).flush({ attributes: kongAttributes });
        await fixture.whenStable();

        expect(fixture.componentInstance.provedorIndisponivel()).toBe(false);
      });

      it('é verdadeiro quando a lista de provedores falha', async () => {
        await fixture.whenStable();
        httpTesting
          .expectOne(`${API_URL}/plugins`)
          .flush(null, { status: 500, statusText: 'Erro interno' });
        await fixture.whenStable();

        expect(fixture.componentInstance.provedorIndisponivel()).toBe(true);
      });

      it('é verdadeiro quando o provedor não está na lista', async () => {
        fixture.componentRef.setInput('pluginInicial', 'nao-existe');
        await fixture.whenStable();
        httpTesting.expectOne(`${API_URL}/plugins`).flush(plugins);
        await fixture.whenStable();

        expect(fixture.componentInstance.provedorIndisponivel()).toBe(true);
      });

      it('é verdadeiro quando os campos do provedor falham, sem sugerir clicar para tentar de novo', async () => {
        await fixture.whenStable();
        httpTesting.expectOne(`${API_URL}/plugins`).flush(plugins);
        httpTesting.expectOne(kongUrl).flush(null, { status: 500, statusText: 'Erro interno' });
        await fixture.whenStable();

        expect(fixture.componentInstance.provedorIndisponivel()).toBe(true);
        const alerta = element.querySelector('[role="alert"]')?.textContent;
        expect(alerta).toContain('Não foi possível carregar os atributos');
        expect(alerta).not.toContain('Clique');
      });
    });

    it('provedorIndisponivel é falso fora do modo bloqueado', async () => {
      fixture.componentRef.setInput('pluginInicial', 'nao-existe');
      await fixture.whenStable();
      httpTesting.expectOne(`${API_URL}/plugins`).flush(plugins);
      await fixture.whenStable();

      expect(fixture.componentInstance.provedorIndisponivel()).toBe(false);
    });

    it('mantém a escolha de provedor habilitada por padrão', async () => {
      await fixture.whenStable();
      httpTesting.expectOne(`${API_URL}/plugins`).flush(plugins);
      await fixture.whenStable();

      expect([...pluginButtons()].some((button) => button.disabled)).toBe(false);
      expect(fixture.componentInstance.pronto()).toBe(false);
    });

    it('usa h3 nos títulos, porque o formulário do gateway que o contém já tem o h2', async () => {
      await fixture.whenStable();
      httpTesting.expectOne(`${API_URL}/plugins`).flush(plugins);
      await fixture.whenStable();

      expect(element.querySelector('h1')).toBeNull();
      expect(element.querySelector('h2')).toBeNull();
      const titulos = [...element.querySelectorAll('h3')].map((h) => h.textContent?.trim());
      expect(titulos).toEqual(['Configuração', 'Provedores disponíveis']);
    });

    it('usa o termo "provedor" (e não "gateway") nos textos visíveis', async () => {
      await fixture.whenStable();
      httpTesting.expectOne(`${API_URL}/plugins`).flush(plugins);
      await fixture.whenStable();

      expect(element.textContent?.toLowerCase()).not.toContain('gateway');
      expect(element.textContent).toContain('Escolha um provedor');
      expect(element.textContent).toContain('Selecione um provedor para configurar');
    });
  });
});
