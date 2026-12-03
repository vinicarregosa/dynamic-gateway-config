import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AuditoriaHistorico } from './auditoria-historico';

const API_URL = 'http://localhost:3001';

describe('AuditoriaHistorico', () => {
  let fixture: ComponentFixture<AuditoriaHistorico>;
  let httpTesting: HttpTestingController;
  let element: HTMLElement;

  const itens = [
    {
      id: 2,
      entidade: 'BACKEND',
      entidadeId: 3,
      acao: 'VERIFICAR',
      usuario: 'poc-mock',
      dataHora: '2026-12-03T20:00:00Z',
      detalhes: 'Status: UP',
    },
    { id: 1, acao: 'CRIAR' },
  ];

  const botao = (texto: string) =>
    [...element.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes(texto),
    )!;

  async function abrir(entidade: 'gateway' | 'backend', id: number): Promise<void> {
    fixture.componentRef.setInput('entidade', entidade);
    fixture.componentRef.setInput('id', id);
    await fixture.whenStable();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AuditoriaHistorico],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AuditoriaHistorico);
    element = fixture.nativeElement;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('busca o histórico do backend ao nascer e mostra "Carregando" enquanto espera', async () => {
    await abrir('backend', 3);

    expect(element.querySelector('[role="status"]')?.textContent).toContain('Carregando');
    httpTesting.expectOne(`${API_URL}/v1/auditoria/backends/3`).flush([]);
  });

  it('busca o histórico do gateway pela rota de gateways', async () => {
    await abrir('gateway', 1);

    httpTesting.expectOne(`${API_URL}/v1/auditoria/gateways/1`).flush([]);
  });

  it('mostra a tabela com Data, Ação, Usuário e Detalhes, e um traço no que falta', async () => {
    await abrir('backend', 3);
    httpTesting.expectOne(`${API_URL}/v1/auditoria/backends/3`).flush(itens);
    await fixture.whenStable();

    expect([...element.querySelectorAll('th')].map((th) => th.textContent?.trim())).toEqual([
      'Data',
      'Ação',
      'Usuário',
      'Detalhes',
    ]);
    const linhas = [...element.querySelectorAll('tbody tr')].map((tr) =>
      [...tr.querySelectorAll('td')].map((td) => td.textContent?.trim()),
    );
    expect(linhas).toEqual([
      ['2026-12-03T20:00:00Z', 'VERIFICAR', 'poc-mock', 'Status: UP'],
      ['—', 'CRIAR', '—', '—'],
    ]);
  });

  it('avisa quando não há registros', async () => {
    await abrir('backend', 3);
    httpTesting.expectOne(`${API_URL}/v1/auditoria/backends/3`).flush([]);
    await fixture.whenStable();

    expect(element.querySelector('table')).toBeNull();
    expect(element.textContent).toContain('Nenhum registro');
  });

  it('com erro, avisa em texto e "Tentar de novo" busca outra vez', async () => {
    await abrir('backend', 99);
    httpTesting
      .expectOne(`${API_URL}/v1/auditoria/backends/99`)
      .flush(null, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Erro');

    botao('Tentar de novo').click();
    httpTesting.expectOne(`${API_URL}/v1/auditoria/backends/99`).flush(itens);
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(element.querySelectorAll('tbody tr').length).toBe(2);
  });

  it('"Atualizar" busca o histórico de novo', async () => {
    await abrir('backend', 3);
    httpTesting.expectOne(`${API_URL}/v1/auditoria/backends/3`).flush([]);
    await fixture.whenStable();

    botao('Atualizar').click();
    httpTesting.expectOne(`${API_URL}/v1/auditoria/backends/3`).flush(itens);
    await fixture.whenStable();

    expect(element.querySelectorAll('tbody tr').length).toBe(2);
  });
});
