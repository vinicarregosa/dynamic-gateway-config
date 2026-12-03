import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BackendDetail } from './backend-detail';

const API_URL = 'http://localhost:3001';
const BACKEND = `${API_URL}/v1/backends/3`;

describe('BackendDetail', () => {
  let fixture: ComponentFixture<BackendDetail>;
  let httpTesting: HttpTestingController;
  let element: HTMLElement;

  const dados = {
    id: 3,
    nome: 'Backend Clientes',
    apiNumero: 'API-003',
    ambiente: 'PRD',
    status: 'DOWN',
    versao: '3.0.0',
    responsavel: 'equipe-c',
    gitlabId: 203,
    baseUrl: 'https://clientes.exemplo.local',
    stack: ['Java', 'Spring'],
    techTags: [],
  };
  const saude = {
    id: 3,
    nome: 'Backend Clientes',
    ultimoStatus: 'DOWN',
    dataUltimaVerificacao: '2026-12-03T10:00:00Z',
    detalhesErro: 'Falha simulada: servidor fora do ar',
  };
  const banco = {
    backendId: 3,
    status: 'DOWN',
    detalhes: 'Banco indisponível (simulado)',
    urlConsultada: 'https://clientes.exemplo.local/health/db',
    dataConsulta: '2026-12-03T10:01:00Z',
  };
  const apis = {
    backendId: 3,
    totalEndpoints: 11,
    totalOperacoes: 22,
    fonte: 'OpenAPI (simulado)',
  };
  const pipeline = { id: 40, status: 'failed', ref: 'main', updatedAt: '2026-12-03T09:00:00Z' };

  // Caminho (depois de /v1/backends/3) -> corpo da resposta. A versão é texto puro.
  const resposta: Record<string, object | string> = {
    '': dados,
    '/status': saude,
    '/versao': '3.0.1',
    '/db/status': banco,
    '/apis/contagem': apis,
    '/statuspipe': pipeline,
  };
  const caminhos = Object.keys(resposta);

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
  const alertas = () => [...element.querySelectorAll('[role="alert"]')];

  // Abre a tela e responde aos 6 pedidos. `falhas` lista os caminhos que respondem 500;
  // `sobrescrever` troca o corpo de um caminho.
  async function abrir(
    falhas: string[] = [],
    sobrescrever: Record<string, object | string> = {},
  ): Promise<void> {
    fixture.componentRef.setInput('id', 3);
    await fixture.whenStable();
    for (const caminho of caminhos) {
      const pedido = httpTesting.expectOne(`${BACKEND}${caminho}`);
      if (falhas.includes(caminho)) {
        pedido.flush(null, { status: 500, statusText: 'Erro interno' });
      } else {
        pedido.flush(sobrescrever[caminho] ?? resposta[caminho]);
      }
    }
    await fixture.whenStable();
  }

  beforeEach(async () => {
    // O compileComponents é preciso porque o template tem um @defer.
    await TestBed.configureTestingModule({
      imports: [BackendDetail],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BackendDetail);
    element = fixture.nativeElement;
  });

  afterEach(() => {
    httpTesting.verify();
    vi.restoreAllMocks();
  });

  it('mostra o título (h2) e "Carregando" em cada indicador enquanto espera', async () => {
    fixture.componentRef.setInput('id', 3);
    await fixture.whenStable();

    expect(element.querySelector('h2')?.textContent).toContain('Detalhe do backend');
    const indicadores = element.querySelectorAll('app-indicador');
    expect(indicadores.length).toBe(6);
    for (const indicador of indicadores) {
      expect(indicador.querySelector('[role="status"]')?.textContent).toContain('Carregando');
    }

    for (const caminho of caminhos) {
      httpTesting.expectOne(`${BACKEND}${caminho}`).flush(resposta[caminho]);
    }
  });

  describe('indicadores prontos', () => {
    beforeEach(() => abrir());

    it('mostra os dados do backend', () => {
      const texto = secao('Dados').textContent;
      expect(texto).toContain('Backend Clientes');
      expect(texto).toContain('API-003');
      expect(texto).toContain('PRD');
      expect(texto).toContain('equipe-c');
      expect(texto).toContain('Java, Spring');
    });

    it('mostra a saúde com o status em texto e os detalhes do erro', () => {
      const texto = secao('Saúde').textContent;
      expect(texto).toContain('Último status');
      expect(texto).toContain('DOWN');
      expect(texto).toContain('Falha simulada: servidor fora do ar');
    });

    it('mostra a versão do GitLab lida como texto puro', () => {
      expect(secao('Versão').textContent).toContain('Versão no GitLab: 3.0.1');
    });

    it('mostra o banco, a contagem de APIs e o último pipeline', () => {
      expect(secao('Banco de dados').textContent).toContain('Banco indisponível (simulado)');
      expect(secao('Contagem de APIs').textContent).toContain('11');
      expect(secao('Contagem de APIs').textContent).toContain('OpenAPI (simulado)');
      expect(secao('Pipeline').textContent).toContain('#40');
      expect(secao('Pipeline').textContent).toContain('failed');
    });

    it('a versão é pedida com responseType text', () => {
      // O pedido de /versao foi respondido em abrir(); aqui pedimos de novo e conferimos.
      botaoPorRotulo('Atualizar versão').click();
      const pedido = httpTesting.expectOne(`${BACKEND}/versao`);
      expect(pedido.request.responseType).toBe('text');
      pedido.flush('3.0.1');
    });
  });

  describe('indicadores independentes', () => {
    it('um indicador que falha mostra erro só na própria caixa, e os outros seguem', async () => {
      await abrir(['/db/status']);

      expect(alertas().length).toBe(1);
      expect(secao('Banco de dados').querySelector('[role="alert"]')?.textContent).toContain(
        'Erro',
      );
      expect(secao('Dados').textContent).toContain('Backend Clientes');
      expect(secao('Saúde').textContent).toContain('DOWN');
      expect(secao('Versão').textContent).toContain('3.0.1');
      expect(secao('Contagem de APIs').textContent).toContain('11');
      expect(secao('Pipeline').textContent).toContain('#40');
    });

    it('todos os indicadores podem falhar sem quebrar a tela, e "Tentar de novo" refaz só o dele', async () => {
      await abrir(caminhos);

      expect(alertas().length).toBe(6);

      secao('Banco de dados').querySelector<HTMLButtonElement>('button')!.click();
      httpTesting.expectOne(`${BACKEND}/db/status`).flush(banco);
      await fixture.whenStable();

      expect(alertas().length).toBe(5);
      expect(secao('Banco de dados').textContent).toContain('Banco indisponível');
    });

    it('cada indicador tem o seu "Atualizar", que refaz só o pedido dele', async () => {
      await abrir();
      const rotulos = [
        ['Atualizar dados', ''],
        ['Atualizar saúde', '/status'],
        ['Atualizar versão', '/versao'],
        ['Atualizar banco', '/db/status'],
        ['Atualizar contagem de APIs', '/apis/contagem'],
        ['Atualizar status do pipeline', '/statuspipe'],
      ];

      for (const [rotulo, caminho] of rotulos) {
        botaoPorRotulo(rotulo).click();
        httpTesting.expectOne(`${BACKEND}${caminho}`).flush(resposta[caminho]);
        await fixture.whenStable();
      }
    });

    it('"Atualizar status" mostra o novo status do pipeline (a API avança o estado a cada consulta)', async () => {
      await abrir([], { '/statuspipe': { id: 41, status: 'created', ref: 'main' } });
      expect(secao('Pipeline').textContent).toContain('created');

      botao('Atualizar status').click();
      httpTesting
        .expectOne(`${BACKEND}/statuspipe`)
        .flush({ id: 41, status: 'running', ref: 'main' });
      await fixture.whenStable();

      expect(secao('Pipeline').textContent).toContain('running');
    });
  });

  describe('backend sem pipeline', () => {
    it('o 404 do statuspipe não é erro: mostra "ainda não tem pipeline" e mantém o executar', async () => {
      fixture.componentRef.setInput('id', 3);
      await fixture.whenStable();
      for (const caminho of caminhos) {
        const pedido = httpTesting.expectOne(`${BACKEND}${caminho}`);
        if (caminho === '/statuspipe') {
          pedido.flush({ status: 404 }, { status: 404, statusText: 'Not Found' });
        } else {
          pedido.flush(resposta[caminho]);
        }
      }
      await fixture.whenStable();

      expect(alertas().length).toBe(0);
      expect(secao('Pipeline').textContent).toContain('ainda não tem pipeline');
      expect(botao('Executar pipeline').disabled).toBe(false);
    });

    it('outro erro do statuspipe continua sendo erro do indicador', async () => {
      await abrir(['/statuspipe']);

      expect(secao('Pipeline').querySelector('[role="alert"]')?.textContent).toContain('Erro');
      // O executar fica fora do indicador: continua disponível.
      expect(botao('Executar pipeline')).toBeDefined();
    });
  });

  describe('verificar agora', () => {
    beforeEach(() => abrir());

    it('envia POST, atualiza a saúde com a resposta e avisa em role="status"', async () => {
      botao('Verificar agora').click();
      const pedido = httpTesting.expectOne(`${BACKEND}/verificar`);
      expect(pedido.request.method).toBe('POST');
      pedido.flush({ ...saude, ultimoStatus: 'UP', detalhesErro: '' });
      await fixture.whenStable();

      const s = secao('Saúde');
      expect(s.querySelector('[role="status"]')?.textContent).toContain(
        'Verificação concluída: UP',
      );
      expect(s.textContent).toContain('UP');
      expect(s.textContent).not.toContain('Falha simulada');
      expect(botao('Verificar agora').disabled).toBe(false);
    });

    it('desabilita o botão durante a verificação e evita pedido duplo', async () => {
      botao('Verificar agora').click();
      await fixture.whenStable();

      expect(botao('Verificando').disabled).toBe(true);
      botao('Verificando').click();
      httpTesting.expectOne(`${BACKEND}/verificar`).flush(saude);
    });

    it('mostra o erro em role="alert" e mantém a saúde anterior', async () => {
      botao('Verificar agora').click();
      httpTesting
        .expectOne(`${BACKEND}/verificar`)
        .flush(null, { status: 500, statusText: 'Erro interno' });
      await fixture.whenStable();

      expect(secao('Saúde').querySelector('[role="alert"]')?.textContent).toContain(
        'Não foi possível verificar o backend',
      );
      expect(secao('Saúde').textContent).toContain('Falha simulada');
    });
  });

  describe('validar versão', () => {
    beforeEach(() => abrir());

    it('diz em texto que as versões divergem, com as duas versões', async () => {
      botao('Validar versão').click();
      const pedido = httpTesting.expectOne(`${BACKEND}/versao/validar`);
      expect(pedido.request.method).toBe('GET');
      pedido.flush({
        backendId: 3,
        versaoEntidade: '3.0.0',
        versaoGitlab: '3.0.1',
        versoesConcordam: false,
      });
      await fixture.whenStable();

      const texto = secao('Versão').querySelector('[role="status"]')?.textContent;
      expect(texto).toContain('As versões divergem');
      expect(texto).toContain('entidade 3.0.0');
      expect(texto).toContain('GitLab');
      expect(texto).toContain('3.0.1');
    });

    it('diz em texto que as versões concordam', async () => {
      botao('Validar versão').click();
      httpTesting.expectOne(`${BACKEND}/versao/validar`).flush({
        backendId: 3,
        versaoEntidade: '3.0.1',
        versaoGitlab: '3.0.1',
        versoesConcordam: true,
      });
      await fixture.whenStable();

      expect(secao('Versão').querySelector('[role="status"]')?.textContent).toContain(
        'As versões concordam',
      );
    });

    it('mostra o erro da validação sem derrubar o indicador de versão', async () => {
      botao('Validar versão').click();
      httpTesting
        .expectOne(`${BACKEND}/versao/validar`)
        .flush(null, { status: 500, statusText: 'Erro interno' });
      await fixture.whenStable();

      expect(secao('Versão').querySelector('[role="alert"]')?.textContent).toContain(
        'Não foi possível validar a versão',
      );
      expect(secao('Versão').textContent).toContain('Versão no GitLab: 3.0.1');
    });
  });

  describe('executar pipeline', () => {
    const executar = (ref: string | null) =>
      httpTesting.expectOne(
        (req) => req.url === `${BACKEND}/runpipe` && req.params.get('ref') === ref,
      );

    beforeEach(() => abrir());

    it('usa "main" como ref padrão', () => {
      const campo = element.querySelector<HTMLInputElement>('.backend-detail__executar input')!;
      expect(campo.value).toBe('main');
    });

    it('envia POST com o ref padrão e mostra o pipeline criado no indicador', async () => {
      botao('Executar pipeline').click();
      const pedido = executar('main');
      expect(pedido.request.method).toBe('POST');
      pedido.flush({ id: 50, status: 'created', ref: 'main' });
      await fixture.whenStable();

      expect(
        element.querySelector('.backend-detail__executar [role="status"]')?.textContent,
      ).toContain('Pipeline 50 criado na ref main (status: created)');
      expect(secao('Pipeline').textContent).toContain('#50');
      expect(secao('Pipeline').textContent).toContain('created');
    });

    it('envia o ref digitado (sem espaços nas pontas)', async () => {
      const campo = element.querySelector<HTMLInputElement>('.backend-detail__executar input')!;
      campo.value = '  dev ';
      campo.dispatchEvent(new Event('input'));

      botao('Executar pipeline').click();
      executar('dev').flush({ id: 51, status: 'created', ref: 'dev' });
      await fixture.whenStable();

      expect(element.textContent).toContain('Pipeline 51 criado na ref dev');
    });

    it('desabilita o botão durante a execução e evita pedido duplo', async () => {
      botao('Executar pipeline').click();
      await fixture.whenStable();

      expect(botao('Executando').disabled).toBe(true);
      botao('Executando').click();
      executar('main').flush({ id: 50, status: 'created', ref: 'main' });
    });

    it('com ref vazio, a API responde 400 e a tela explica o ref inválido', async () => {
      const campo = element.querySelector<HTMLInputElement>('.backend-detail__executar input')!;
      campo.value = '';
      campo.dispatchEvent(new Event('input'));

      botao('Executar pipeline').click();
      executar('').flush(
        { status: 400, message: 'ref inválido' },
        { status: 400, statusText: 'Bad Request' },
      );
      await fixture.whenStable();

      const alerta = element.querySelector('.backend-detail__executar [role="alert"]');
      expect(alerta?.textContent).toContain('O ref informado é inválido');
      // O valor digitado continua no campo.
      expect(campo.value).toBe('');
      expect(secao('Pipeline').textContent).toContain('#40');
    });

    it('com outro erro, mostra a mensagem genérica', async () => {
      botao('Executar pipeline').click();
      executar('main').flush(null, { status: 500, statusText: 'Erro interno' });
      await fixture.whenStable();

      expect(
        element.querySelector('.backend-detail__executar [role="alert"]')?.textContent,
      ).toContain('Não foi possível executar o pipeline');
    });
  });

  describe('editar e excluir', () => {
    beforeEach(() => abrir());

    it('Editar avisa o pai com o id', () => {
      const aoEditar = vi.fn();
      fixture.componentInstance.editar.subscribe(aoEditar);

      botao('Editar').click();

      expect(aoEditar).toHaveBeenCalledWith(3);
    });

    it('Voltar avisa o pai', () => {
      const aoVoltar = vi.fn();
      fixture.componentInstance.voltar.subscribe(aoVoltar);

      botao('Voltar').click();

      expect(aoVoltar).toHaveBeenCalledTimes(1);
    });

    it('Excluir pede confirmação, envia DELETE e volta para a lista', async () => {
      const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
      const aoVoltar = vi.fn();
      fixture.componentInstance.voltar.subscribe(aoVoltar);

      botao('Excluir').click();
      const pedido = httpTesting.expectOne(BACKEND);
      expect(pedido.request.method).toBe('DELETE');
      expect(aoVoltar).not.toHaveBeenCalled();
      pedido.flush(null);

      expect(confirmar).toHaveBeenCalledWith('Excluir o backend "Backend Clientes"?');
      expect(aoVoltar).toHaveBeenCalledTimes(1);
    });

    it('não chama a API nem volta se o usuário cancelar a confirmação', () => {
      vi.spyOn(window, 'confirm').mockReturnValue(false);
      const aoVoltar = vi.fn();
      fixture.componentInstance.voltar.subscribe(aoVoltar);

      botao('Excluir').click();

      httpTesting.expectNone(BACKEND);
      expect(aoVoltar).not.toHaveBeenCalled();
    });

    it('mostra o erro e continua na tela quando a exclusão falha', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      const aoVoltar = vi.fn();
      fixture.componentInstance.voltar.subscribe(aoVoltar);

      botao('Excluir').click();
      httpTesting.expectOne(BACKEND).flush(null, { status: 404, statusText: 'Not Found' });
      await fixture.whenStable();

      expect(alertas().map((a) => a.textContent)).toEqual([
        expect.stringContaining('Não foi possível excluir o backend'),
      ]);
      expect(aoVoltar).not.toHaveBeenCalled();
      expect(botao('Excluir').disabled).toBe(false);
    });

    it('desabilita o Excluir durante a exclusão', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true);

      botao('Excluir').click();
      await fixture.whenStable();

      expect(botao('Excluindo').disabled).toBe(true);
      httpTesting.expectOne(BACKEND).flush(null);
    });
  });

  it('se os dados ainda não carregaram, a confirmação usa o id no lugar do nome', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fixture.componentRef.setInput('id', 3);
    await fixture.whenStable();

    botao('Excluir').click();

    expect(confirmar).toHaveBeenCalledWith('Excluir o backend "#3"?');
    for (const caminho of caminhos) {
      httpTesting.expectOne(`${BACKEND}${caminho}`).flush(resposta[caminho]);
    }
  });

  describe('auditoria', () => {
    beforeEach(() => abrir());

    it('não busca nada antes de clicar em "Ver histórico"', () => {
      expect(botao('Ver histórico')).toBeDefined();
      httpTesting.expectNone(`${API_URL}/v1/auditoria/backends/3`);
      expect(element.querySelector('app-auditoria-historico')).toBeNull();
    });

    it('busca e mostra o histórico do backend depois do clique', async () => {
      botao('Ver histórico').click();
      await fixture.whenStable();
      httpTesting.expectOne(`${API_URL}/v1/auditoria/backends/3`).flush([
        {
          id: 1,
          acao: 'VERIFICAR',
          usuario: 'poc-mock',
          dataHora: '2026-12-03T10:00:00Z',
          detalhes: 'UP',
        },
      ]);
      await fixture.whenStable();

      expect(element.querySelector('app-auditoria-historico tbody')?.textContent).toContain(
        'VERIFICAR',
      );
    });
  });
});
