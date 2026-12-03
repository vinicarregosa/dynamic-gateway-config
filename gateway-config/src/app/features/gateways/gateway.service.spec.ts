import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API_URL } from '../../api-url';
import { GitLabPipelineDTO } from '../pipeline.model';
import {
  GatewayCreateDTO,
  GatewayEndpointCountDTO,
  GatewayHealthStatusDTO,
  GatewayResponseDTO,
  GatewayVersionDTO,
} from './gateway.model';
import { GatewayService } from './gateway.service';

describe('GatewayService', () => {
  let service: GatewayService;
  let httpTesting: HttpTestingController;
  let apiUrl: string;

  const gateway: GatewayResponseDTO = {
    id: 1,
    nome: 'Gateway Pagamentos',
    ativo: true,
    plugin: 'kong',
    configuracao: { environment: 'production' },
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(GatewayService);
    httpTesting = TestBed.inject(HttpTestingController);
    apiUrl = TestBed.inject(API_URL);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('lista os gateways', () => {
    let result: GatewayResponseDTO[] | undefined;

    service.listar().subscribe((response) => (result = response));

    const request = httpTesting.expectOne(`${apiUrl}/v1/gateways`);
    expect(request.request.method).toBe('GET');
    request.flush([gateway]);

    expect(result).toEqual([gateway]);
  });

  it('busca um gateway pelo id', () => {
    let result: GatewayResponseDTO | undefined;

    service.buscarPorId(1).subscribe((response) => (result = response));

    const request = httpTesting.expectOne(`${apiUrl}/v1/gateways/1`);
    expect(request.request.method).toBe('GET');
    request.flush(gateway);

    expect(result).toEqual(gateway);
  });

  it('cria um gateway enviando o corpo e devolve o gateway criado', () => {
    const novo: GatewayCreateDTO = {
      nome: 'Gateway Pagamentos',
      contextPath: '/pagamentos',
      backendIds: [1, 2],
      plugin: 'kong',
      configuracao: { environment: 'production' },
    };
    let result: GatewayResponseDTO | undefined;

    service.criar(novo).subscribe((response) => (result = response));

    const request = httpTesting.expectOne(`${apiUrl}/v1/gateways`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(novo);
    request.flush(gateway);

    expect(result).toEqual(gateway);
  });

  it('atualiza um gateway com PUT no id informado', () => {
    const alteracao = { nome: 'Novo nome', configuracao: { environment: 'development' } };
    let result: GatewayResponseDTO | undefined;

    service.atualizar(1, alteracao).subscribe((response) => (result = response));

    const request = httpTesting.expectOne(`${apiUrl}/v1/gateways/1`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(alteracao);
    request.flush({ ...gateway, nome: 'Novo nome' });

    expect(result?.nome).toBe('Novo nome');
  });

  it('deleta um gateway e aceita a resposta com corpo vazio', () => {
    let result: unknown = 'ainda não respondeu';

    service.deletar(1).subscribe((response) => (result = response));

    const request = httpTesting.expectOne(`${apiUrl}/v1/gateways/1`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);

    expect(result).toBeNull();
  });

  it('ativa um gateway com PATCH e devolve o gateway', () => {
    let result: GatewayResponseDTO | undefined;

    service.ativar(1).subscribe((response) => (result = response));

    const request = httpTesting.expectOne(`${apiUrl}/v1/gateways/1/ativar`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toBeNull();
    request.flush({ ...gateway, ativo: true });

    expect(result?.ativo).toBe(true);
  });

  it('desativa um gateway com PATCH e devolve o gateway', () => {
    let result: GatewayResponseDTO | undefined;

    service.desativar(1).subscribe((response) => (result = response));

    const request = httpTesting.expectOne(`${apiUrl}/v1/gateways/1/desativar`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toBeNull();
    request.flush({ ...gateway, ativo: false });

    expect(result?.ativo).toBe(false);
  });

  describe('indicadores', () => {
    it('busca a versão do GitLab com GET', () => {
      let result: GatewayVersionDTO | undefined;

      service.versao(1).subscribe((response) => (result = response));

      const request = httpTesting.expectOne(`${apiUrl}/v1/gateways/1/versao`);
      expect(request.request.method).toBe('GET');
      request.flush({ gatewayId: 1, nomeGateway: 'Gateway Pagamentos', versaoGitlab: '1.4.2' });

      expect(result?.versaoGitlab).toBe('1.4.2');
    });

    it('busca o status agregado com GET', () => {
      let result: GatewayHealthStatusDTO | undefined;

      service.status(1).subscribe((response) => (result = response));

      const request = httpTesting.expectOne(`${apiUrl}/v1/gateways/1/status`);
      expect(request.request.method).toBe('GET');
      request.flush({ gatewayId: 1, statusAgregado: 'DEGRADED', totalBackends: 2, backends: [] });

      expect(result?.statusAgregado).toBe('DEGRADED');
    });

    it('lista os pipelines com GET', () => {
      let result: GitLabPipelineDTO[] | undefined;

      service.pipelines(1).subscribe((response) => (result = response));

      const request = httpTesting.expectOne(`${apiUrl}/v1/gateways/1/pipelines`);
      expect(request.request.method).toBe('GET');
      request.flush([{ id: 20, status: 'success' }]);

      expect(result).toEqual([{ id: 20, status: 'success' }]);
    });

    it('consulta o status de um pipeline enviando pipelineId', () => {
      service.statusPipeline(1, 20).subscribe();

      const request = httpTesting.expectOne(
        (req) => req.url === `${apiUrl}/v1/gateways/1/pipeline/status`,
      );
      expect(request.request.method).toBe('GET');
      expect(request.request.params.get('pipelineId')).toBe('20');
      request.flush({ id: 20 });
    });

    it('sem pipelineId, ele não vai na URL', () => {
      service.statusPipeline(1).subscribe();

      // A string exata inclui os parâmetros: um "?pipelineId=" sobrando faria este teste falhar.
      const request = httpTesting.expectOne(`${apiUrl}/v1/gateways/1/pipeline/status`);
      expect(request.request.params.keys()).toEqual([]);
      request.flush({ id: 21 });
    });

    it('busca a contagem de endpoints com GET', () => {
      let result: GatewayEndpointCountDTO | undefined;

      service.contagemEndpoints(1).subscribe((response) => (result = response));

      const request = httpTesting.expectOne(`${apiUrl}/v1/gateways/1/endpoints/contagem`);
      expect(request.request.method).toBe('GET');
      request.flush({ gatewayId: 1, totalBackends: 2, fonte: 'simulado' });

      expect(result?.totalBackends).toBe(2);
    });
  });

  it('repassa o erro 400 de validação com o corpo da API', () => {
    const erro = {
      status: 400,
      message: 'Dados inválidos',
      timestamp: '2026-12-03T19:43:57.367Z',
      errors: [{ campo: 'nome', mensagem: 'Obrigatório' }],
    };
    let result: HttpErrorResponse | undefined;

    service
      .criar({ nome: '', contextPath: '/x', backendIds: [] })
      .subscribe({ error: (e: HttpErrorResponse) => (result = e) });

    httpTesting
      .expectOne(`${apiUrl}/v1/gateways`)
      .flush(erro, { status: 400, statusText: 'Bad Request' });

    expect(result?.status).toBe(400);
    expect(result?.error).toEqual(erro);
  });
});

describe('GatewayService com API_URL fornecido', () => {
  it('usa o endereço do token em vez do padrão', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: 'https://api.exemplo.com' },
      ],
    });
    const service = TestBed.inject(GatewayService);
    const httpTesting = TestBed.inject(HttpTestingController);

    service.listar().subscribe();

    httpTesting.expectOne('https://api.exemplo.com/v1/gateways').flush([]);
    httpTesting.verify();
  });
});
