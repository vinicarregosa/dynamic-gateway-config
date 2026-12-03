import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { GatewayDetail } from './gateway-detail';

const API_URL = 'http://localhost:3001';
const GATEWAY = `${API_URL}/v1/gateways/1`;

describe('GatewayDetail', () => {
  let fixture: ComponentFixture<GatewayDetail>;
  let httpTesting: HttpTestingController;
  let element: HTMLElement;

  const dados = {
    id: 1,
    nome: 'Gateway Pagamentos',
    ativo: true,
    plugin: 'kong',
    contextPath: '/pagamentos',
    host: 'gw-pag.internal',
    porta: '8080',
    gitlabId: 101,
    tags: ['pagamento', 'producao'],
  };
  const status = {
    gatewayId: 1,
    nomeGateway: 'Gateway Pagamentos',
    ativo: true,
    statusAgregado: 'DEGRADED',
    totalBackends: 3,
    totalUp: 1,
    totalDown: 1,
    totalUnknown: 0,
    backends: [
      { backendId: 1, nome: 'Backend Pagamentos', ultimoStatus: 'UP' },
      { backendId: 2, nome: 'Backend Cadastro', ultimoStatus: 'DOWN' },
      { backendId: 3, nome: 'Backend Lento', ultimoStatus: 'DEGRADED' },
    ],
  };
  const versao = { gatewayId: 1, nomeGateway: 'Gateway Pagamentos', versaoGitlab: '1.4.2' };
  const contagem = { gatewayId: 1, totalBackends: 3, fonte: 'backends vinculados (simulado)' };
  const pipelines = [
    { id: 21, status: 'running', ref: 'main', updatedAt: '2026-12-03T10:00:00Z' },
    { id: 20, status: 'success', ref: 'main', updatedAt: '2026-12-02T10:00:00Z' },
  ];

  const resposta: Record<string, object> = {
    '': dados,
    '/status': status,
    '/versao': versao,
    '/endpoints/contagem': contagem,
    '/pipelines': pipelines,
  };
  const caminhos = Object.keys(resposta);

  // Cada indicador é uma seção própria: o título (h3) identifica qual.
  const secao = (titulo: string) =>
    [...element.querySelectorAll<HTMLElement>('app-indicador')].find(
      (i) => i.querySelector('h3')?.textContent?.trim() === titulo,
    )!;
  const botaoPorRotulo = (rotulo: string) =>
    element.querySelector<HTMLButtonElement>(`button[aria-label="${rotulo}"]`)!;
  const botao = (texto: string) =>
    [...element.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes(texto),
    )!;

  // Abre a tela e responde aos 5 pedidos; `falhas` lista os caminhos que respondem 500.
  async function abrir(falhas: string[] = []): Promise<void> {
    fixture.componentRef.setInput('id', 1);
    await fixture.whenStable();
    for (const caminho of caminhos) {
      const pedido = httpTesting.expectOne(`${GATEWAY}${caminho}`);
      if (falhas.includes(caminho)) {
        pedido.flush(null, { status: 500, statusText: 'Erro interno' });
      } else {
        pedido.flush(resposta[caminho]);
      }
    }
    await fixture.whenStable();
  }

  beforeEach(async () => {
    // O compileComponents é preciso porque o template tem um @defer.
    await TestBed.configureTestingModule({
      imports: [GatewayDetail],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(GatewayDetail);
    element = fixture.nativeElement;
  });

  afterEach(() => {
    httpTesting.verify();
    vi.restoreAllMocks();
  });

  it('mostra o título (h2) e "Carregando" em cada indicador enquanto espera', async () => {
    fixture.componentRef.setInput('id', 1);
    await fixture.whenStable();

    expect(element.querySelector('h2')?.textContent).toContain('Detalhe do gateway');
    const indicadores = element.querySelectorAll('app-indicador');
    expect(indicadores.length).toBe(5);
    for (const indicador of indicadores) {
      expect(indicador.querySelector('[role="status"]')?.textContent).toContain('Carregando');
    }

    for (const caminho of caminhos) {
      httpTesting.expectOne(`${GATEWAY}${caminho}`).flush(resposta[caminho]);
    }
  });

  it('mostra os dados do gateway', async () => {
    await abrir();

    const texto = secao('Dados').textContent;
    expect(texto).toContain('Gateway Pagamentos');
    expect(texto).toContain('Ativo');
    expect(texto).toContain('kong');
    expect(texto).toContain('/pagamentos');
    expect(texto).toContain('gw-pag.internal:8080');
    expect(texto).toContain('pagamento, producao');
  });

  it('mostra o status agregado e a tabela de backends, cada um com link para o detalhe', async () => {
    await abrir();

    const s = secao('Status dos backends');
    expect(s.textContent).toContain('Status agregado: DEGRADED');
    expect(s.textContent).toContain('3 backends: 1 UP, 1 DOWN, 0 UNKNOWN');
    const links = [...s.querySelectorAll('a')].map((a) => [
      a.textContent?.trim(),
      a.getAttribute('href'),
    ]);
    expect(links).toEqual([
      ['Backend Pagamentos', '#/backends/1'],
      ['Backend Cadastro', '#/backends/2'],
      ['Backend Lento', '#/backends/3'],
    ]);
    expect(
      [...s.querySelectorAll('tbody tr')].map((tr) => tr.children[1].textContent?.trim()),
    ).toEqual(['UP', 'DOWN', 'DEGRADED']);
  });

  it('explica a diferença quando a soma dos contadores é menor que o total (DEGRADED)', async () => {
    await abrir();

    expect(secao('Status dos backends').textContent).toContain('1 em outro estado');
  });

  it('não fala em "outro estado" quando os contadores fecham o total', async () => {
    fixture.componentRef.setInput('id', 1);
    await fixture.whenStable();
    for (const caminho of caminhos) {
      const corpo =
        caminho === '/status'
          ? { ...status, totalBackends: 2, statusAgregado: 'UNKNOWN', backends: [] }
          : resposta[caminho];
      httpTesting.expectOne(`${GATEWAY}${caminho}`).flush(corpo);
    }
    await fixture.whenStable();

    const s = secao('Status dos backends');
    expect(s.textContent).not.toContain('outro estado');
    expect(s.textContent).toContain('Nenhum backend vinculado');
    expect(s.querySelector('table')).toBeNull();
  });

  it('mostra a versão, a contagem de endpoints e os pipelines', async () => {
    await abrir();

    expect(secao('Versão').textContent).toContain('Versão no GitLab: 1.4.2');
    expect(secao('Contagem de endpoints').textContent).toContain('Backends vinculados: 3');
    expect(secao('Contagem de endpoints').textContent).toContain('backends vinculados (simulado)');
    const linhas = [...secao('Pipelines').querySelectorAll('tbody tr')].map((tr) =>
      [...tr.querySelectorAll('td')].slice(0, 3).map((td) => td.textContent?.trim()),
    );
    expect(linhas).toEqual([
      ['#21', 'running', 'main'],
      ['#20', 'success', 'main'],
    ]);
  });

  it('avisa quando o gateway não tem pipelines', async () => {
    fixture.componentRef.setInput('id', 1);
    await fixture.whenStable();
    for (const caminho of caminhos) {
      httpTesting
        .expectOne(`${GATEWAY}${caminho}`)
        .flush(caminho === '/pipelines' ? [] : resposta[caminho]);
    }
    await fixture.whenStable();

    expect(secao('Pipelines').textContent).toContain('Nenhum pipeline');
    expect(secao('Pipelines').querySelector('table')).toBeNull();
  });

  describe('indicadores independentes', () => {
    it('um indicador que falha mostra erro só na própria caixa, e os outros seguem', async () => {
      await abrir(['/versao']);

      const alertas = element.querySelectorAll('[role="alert"]');
      expect(alertas.length).toBe(1);
      expect(secao('Versão').querySelector('[role="alert"]')?.textContent).toContain('Erro');
      expect(secao('Dados').textContent).toContain('Gateway Pagamentos');
      expect(secao('Status dos backends').textContent).toContain('DEGRADED');
      expect(secao('Contagem de endpoints').textContent).toContain('Backends vinculados: 3');
      expect(secao('Pipelines').querySelectorAll('tbody tr').length).toBe(2);
    });

    it('vários indicadores podem falhar ao mesmo tempo, cada um com o seu erro', async () => {
      await abrir(['/versao', '/status', '/pipelines']);

      expect(element.querySelectorAll('[role="alert"]').length).toBe(3);
      expect(secao('Dados').querySelector('[role="alert"]')).toBeNull();
    });

    it('"Tentar de novo" refaz só o pedido do indicador com erro', async () => {
      await abrir(['/status']);

      botao('Tentar de novo').click();
      httpTesting.expectOne(`${GATEWAY}/status`).flush(status);
      await fixture.whenStable();

      expect(element.querySelector('[role="alert"]')).toBeNull();
      expect(secao('Status dos backends').textContent).toContain('DEGRADED');
    });

    it('cada indicador tem o seu "Atualizar", que refaz só o pedido dele', async () => {
      await abrir();
      const rotulos = [
        ['Atualizar dados', ''],
        ['Atualizar status', '/status'],
        ['Atualizar versão', '/versao'],
        ['Atualizar contagem de endpoints', '/endpoints/contagem'],
        ['Atualizar pipelines', '/pipelines'],
      ];

      for (const [rotulo, caminho] of rotulos) {
        botaoPorRotulo(rotulo).click();
        httpTesting.expectOne(`${GATEWAY}${caminho}`).flush(resposta[caminho]);
        await fixture.whenStable();
      }
    });

    it('enquanto atualiza, o indicador mostra "Carregando" e depois o valor novo', async () => {
      await abrir();

      botaoPorRotulo('Atualizar versão').click();
      await fixture.whenStable();
      expect(secao('Versão').textContent).toContain('Carregando');

      httpTesting.expectOne(`${GATEWAY}/versao`).flush({ ...versao, versaoGitlab: '1.5.0' });
      await fixture.whenStable();

      expect(secao('Versão').textContent).toContain('Versão no GitLab: 1.5.0');
    });
  });

  describe('consultar status de um pipeline', () => {
    const consultar = (id: number) =>
      httpTesting.expectOne(
        (req) =>
          req.url === `${GATEWAY}/pipeline/status` && req.params.get('pipelineId') === String(id),
      );

    it('envia o pipelineId, troca só a linha pelo pipeline devolvido e avisa em role="status"', async () => {
      await abrir();

      botaoPorRotulo('Consultar status do pipeline 21').click();
      const pedido = consultar(21);
      expect(pedido.request.method).toBe('GET');
      pedido.flush({ id: 21, status: 'success', ref: 'main' });
      await fixture.whenStable();

      const linhas = [...secao('Pipelines').querySelectorAll('tbody tr')].map((tr) =>
        [...tr.querySelectorAll('td')].slice(0, 2).map((td) => td.textContent?.trim()),
      );
      expect(linhas).toEqual([
        ['#21', 'success'],
        ['#20', 'success'],
      ]);
      expect(secao('Pipelines').querySelector('[role="status"]')?.textContent).toContain(
        'Pipeline 21: status success',
      );
    });

    it('desabilita os botões de consulta enquanto uma consulta está em andamento', async () => {
      await abrir();

      botaoPorRotulo('Consultar status do pipeline 21').click();
      await fixture.whenStable();

      expect(botaoPorRotulo('Consultar status do pipeline 21').disabled).toBe(true);
      expect(botaoPorRotulo('Consultar status do pipeline 20').disabled).toBe(true);

      consultar(21).flush({ id: 21, status: 'success' });
      await fixture.whenStable();

      expect(botaoPorRotulo('Consultar status do pipeline 20').disabled).toBe(false);
    });

    it('mostra o erro da consulta sem derrubar a tabela', async () => {
      await abrir();

      botaoPorRotulo('Consultar status do pipeline 20').click();
      consultar(20).flush(null, { status: 404, statusText: 'Not Found' });
      await fixture.whenStable();

      expect(secao('Pipelines').querySelector('[role="alert"]')?.textContent).toContain(
        'Não foi possível consultar o status do pipeline 20',
      );
      expect(secao('Pipelines').querySelectorAll('tbody tr').length).toBe(2);
      expect(botaoPorRotulo('Consultar status do pipeline 20').disabled).toBe(false);
    });
  });

  describe('auditoria', () => {
    it('mostra o botão "Ver histórico" e não busca nada antes do clique', async () => {
      await abrir();

      expect(botao('Ver histórico')).toBeDefined();
      httpTesting.expectNone(`${API_URL}/v1/auditoria/gateways/1`);
      expect(element.querySelector('app-auditoria-historico')).toBeNull();
    });

    it('busca e mostra o histórico depois de clicar em "Ver histórico"', async () => {
      await abrir();

      botao('Ver histórico').click();
      await fixture.whenStable();
      httpTesting.expectOne(`${API_URL}/v1/auditoria/gateways/1`).flush([
        {
          id: 1,
          acao: 'ATIVAR',
          usuario: 'poc-mock',
          dataHora: '2026-12-03T10:00:00Z',
          detalhes: 'x',
        },
      ]);
      await fixture.whenStable();

      expect(element.querySelector('app-auditoria-historico')).not.toBeNull();
      expect(element.querySelector('app-auditoria-historico tbody')?.textContent).toContain(
        'ATIVAR',
      );
      expect(element.textContent).not.toContain('Ver histórico');
    });
  });

  it('Voltar avisa o pai', async () => {
    const aoVoltar = vi.fn();
    fixture.componentInstance.voltar.subscribe(aoVoltar);
    await abrir();

    botao('Voltar').click();

    expect(aoVoltar).toHaveBeenCalledTimes(1);
  });
});
