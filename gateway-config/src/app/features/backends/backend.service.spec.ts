import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API_URL } from '../../api-url';
import {
  BackendApiCountDTO,
  BackendCreateDTO,
  BackendDbStatusDTO,
  BackendHealthStatusDTO,
  BackendResponseDTO,
  BackendVersionValidationDTO,
  PageBackendResponseDTO,
} from './backend.model';
import { BackendService } from './backend.service';

describe('BackendService', () => {
  let service: BackendService;
  let httpTesting: HttpTestingController;
  let apiUrl: string;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(BackendService);
    httpTesting = TestBed.inject(HttpTestingController);
    apiUrl = TestBed.inject(API_URL);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('lista os backends enviando page, size, ambiente e status', () => {
    const pagina: PageBackendResponseDTO = {
      content: [{ id: 1, nome: 'Backend Pagamentos', apiNumero: 'API-001' }],
      totalElements: 1,
      totalPages: 1,
      size: 5,
      number: 2,
      first: false,
      last: true,
      empty: false,
      numberOfElements: 1,
    };
    let result: PageBackendResponseDTO | undefined;

    service
      .listar({ page: 2, size: 5, ambiente: 'PRD', status: 'UP' })
      .subscribe((response) => (result = response));

    const request = httpTesting.expectOne((req) => req.url === `${apiUrl}/v1/backends`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('size')).toBe('5');
    expect(request.request.params.get('ambiente')).toBe('PRD');
    expect(request.request.params.get('status')).toBe('UP');
    request.flush(pagina);

    expect(result).toEqual(pagina);
  });

  it('não envia os filtros que não foram informados', () => {
    service.listar({ page: 0 }).subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${apiUrl}/v1/backends`);
    expect(request.request.params.keys()).toEqual(['page']);
    request.flush({});
  });

  it('lista sem nenhum parâmetro quando não recebe filtros', () => {
    service.listar().subscribe();

    const request = httpTesting.expectOne(`${apiUrl}/v1/backends`);
    expect(request.request.params.keys()).toEqual([]);
    request.flush({});
  });

  it('busca um backend pelo id', () => {
    const backend: BackendResponseDTO = { id: 3, nome: 'Backend Clientes', apiNumero: 'API-003' };
    let result: BackendResponseDTO | undefined;

    service.buscarPorId(3).subscribe((response) => (result = response));

    const request = httpTesting.expectOne(`${apiUrl}/v1/backends/3`);
    expect(request.request.method).toBe('GET');
    request.flush(backend);

    expect(result).toEqual(backend);
  });

  describe('cadastro', () => {
    const novo: BackendCreateDTO = {
      nome: 'Backend Novo',
      descricao: '',
      versao: '',
      gitlabId: 204,
      status: 'UNKNOWN',
      ambiente: 'DEV',
      responsavel: '',
      baseUrl: '',
      urlRepo: '',
      urlDocumentacao: '',
      urlLogs: '',
      urlHealthCheck: '',
      apiNumero: '',
      stack: ['Java'],
      techTags: [],
    };

    it('cria um backend com POST enviando o corpo', () => {
      let result: BackendResponseDTO | undefined;

      service.criar(novo).subscribe((response) => (result = response));

      const request = httpTesting.expectOne(`${apiUrl}/v1/backends`);
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual(novo);
      request.flush({ id: 4, nome: 'Backend Novo' });

      expect(result?.id).toBe(4);
    });

    it('atualiza um backend com PUT no id informado', () => {
      let result: BackendResponseDTO | undefined;

      service.atualizar(3, { nome: 'Outro nome' }).subscribe((response) => (result = response));

      const request = httpTesting.expectOne(`${apiUrl}/v1/backends/3`);
      expect(request.request.method).toBe('PUT');
      expect(request.request.body).toEqual({ nome: 'Outro nome' });
      request.flush({ id: 3, nome: 'Outro nome' });

      expect(result?.nome).toBe('Outro nome');
    });

    it('deleta um backend e aceita a resposta com corpo vazio', () => {
      let result: unknown = 'ainda não respondeu';

      service.deletar(3).subscribe((response) => (result = response));

      const request = httpTesting.expectOne(`${apiUrl}/v1/backends/3`);
      expect(request.request.method).toBe('DELETE');
      request.flush(null);

      expect(result).toBeNull();
    });

    it('repassa o erro 400 de validação com o corpo da API', () => {
      const erro = {
        status: 400,
        message: 'Dados inválidos',
        timestamp: '2026-12-03T19:43:57',
        errors: [{ campo: 'nome', mensagem: 'Deve ter no máximo 100 caracteres' }],
      };
      let result: HttpErrorResponse | undefined;

      service.criar(novo).subscribe({ error: (e: HttpErrorResponse) => (result = e) });

      httpTesting
        .expectOne(`${apiUrl}/v1/backends`)
        .flush(erro, { status: 400, statusText: 'Bad Request' });

      expect(result?.status).toBe(400);
      expect(result?.error).toEqual(erro);
    });
  });

  describe('indicadores e ações', () => {
    it('verifica o backend com POST e sem corpo', () => {
      let result: BackendHealthStatusDTO | undefined;

      service.verificar(1).subscribe((response) => (result = response));

      const request = httpTesting.expectOne(`${apiUrl}/v1/backends/1/verificar`);
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toBeNull();
      request.flush({ id: 1, ultimoStatus: 'UP' });

      expect(result?.ultimoStatus).toBe('UP');
    });

    it('lê o status guardado com GET', () => {
      service.status(1).subscribe();

      const request = httpTesting.expectOne(`${apiUrl}/v1/backends/1/status`);
      expect(request.request.method).toBe('GET');
      request.flush({ id: 1, ultimoStatus: 'DOWN' });
    });

    it('executa o pipeline com POST enviando o ref', () => {
      service.executarPipeline(2, 'dev').subscribe();

      const request = httpTesting.expectOne((req) => req.url === `${apiUrl}/v1/backends/2/runpipe`);
      expect(request.request.method).toBe('POST');
      expect(request.request.params.get('ref')).toBe('dev');
      request.flush({ id: 30, status: 'created', ref: 'dev' });
    });

    it('sem ref, ele não vai na URL', () => {
      service.executarPipeline(2).subscribe();

      // A string exata inclui os parâmetros: um "?ref=" sobrando faria este teste falhar.
      const request = httpTesting.expectOne(`${apiUrl}/v1/backends/2/runpipe`);
      expect(request.request.method).toBe('POST');
      expect(request.request.params.keys()).toEqual([]);
      request.flush({ id: 31 });
    });

    it('um ref vazio vai na URL, para a API responder 400', () => {
      let status: number | undefined;

      service
        .executarPipeline(2, '')
        .subscribe({ error: (e: HttpErrorResponse) => (status = e.status) });

      const request = httpTesting.expectOne((req) => req.url === `${apiUrl}/v1/backends/2/runpipe`);
      expect(request.request.params.has('ref')).toBe(true);
      expect(request.request.params.get('ref')).toBe('');
      request.flush(null, { status: 400, statusText: 'Bad Request' });

      expect(status).toBe(400);
    });

    it('consulta o status do pipeline com GET', () => {
      service.statusPipe(2).subscribe();

      const request = httpTesting.expectOne(`${apiUrl}/v1/backends/2/statuspipe`);
      expect(request.request.method).toBe('GET');
      request.flush({ id: 30, status: 'running' });
    });

    it('lê a versão como texto puro (responseType text)', () => {
      let result: string | undefined;

      service.versao(1).subscribe((response) => (result = response));

      const request = httpTesting.expectOne(`${apiUrl}/v1/backends/1/versao`);
      expect(request.request.method).toBe('GET');
      expect(request.request.responseType).toBe('text');
      // Texto puro: se o serviço tentasse ler JSON, "1.0.0" quebraria.
      request.flush('1.0.0');

      expect(result).toBe('1.0.0');
    });

    it('valida a versão com GET', () => {
      let result: BackendVersionValidationDTO | undefined;

      service.validarVersao(3).subscribe((response) => (result = response));

      const request = httpTesting.expectOne(`${apiUrl}/v1/backends/3/versao/validar`);
      expect(request.request.method).toBe('GET');
      request.flush({ backendId: 3, versoesConcordam: false });

      expect(result?.versoesConcordam).toBe(false);
    });

    it('consulta o banco com GET', () => {
      let result: BackendDbStatusDTO | undefined;

      service.statusDb(1).subscribe((response) => (result = response));

      const request = httpTesting.expectOne(`${apiUrl}/v1/backends/1/db/status`);
      expect(request.request.method).toBe('GET');
      request.flush({ backendId: 1, status: 'UP' });

      expect(result?.status).toBe('UP');
    });

    it('busca a contagem de APIs com GET', () => {
      let result: BackendApiCountDTO | undefined;

      service.contagemApis(1).subscribe((response) => (result = response));

      const request = httpTesting.expectOne(`${apiUrl}/v1/backends/1/apis/contagem`);
      expect(request.request.method).toBe('GET');
      request.flush({ backendId: 1, totalEndpoints: 5, totalOperacoes: 10 });

      expect(result?.totalEndpoints).toBe(5);
    });
  });
});

describe('BackendService com API_URL fornecido', () => {
  it('usa o endereço do token em vez do padrão', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: 'https://api.exemplo.com' },
      ],
    });
    const service = TestBed.inject(BackendService);
    const httpTesting = TestBed.inject(HttpTestingController);

    service.listar().subscribe();

    httpTesting.expectOne('https://api.exemplo.com/v1/backends').flush({});
    httpTesting.verify();
  });
});
