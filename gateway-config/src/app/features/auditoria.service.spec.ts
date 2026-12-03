import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API_URL } from '../api-url';
import { AuditoriaItem } from './auditoria.model';
import { AuditoriaService } from './auditoria.service';

describe('AuditoriaService', () => {
  let service: AuditoriaService;
  let httpTesting: HttpTestingController;
  let apiUrl: string;

  const itens: AuditoriaItem[] = [
    { id: 2, entidade: 'GATEWAY', entidadeId: 1, acao: 'ATUALIZAR', usuario: 'poc-mock' },
    { id: 1, entidade: 'GATEWAY', entidadeId: 1, acao: 'CRIAR', usuario: 'poc-mock' },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(AuditoriaService);
    httpTesting = TestBed.inject(HttpTestingController);
    apiUrl = TestBed.inject(API_URL);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('lê o histórico de um gateway com GET', () => {
    let result: AuditoriaItem[] | undefined;

    service.doGateway(1).subscribe((response) => (result = response));

    const request = httpTesting.expectOne(`${apiUrl}/v1/auditoria/gateways/1`);
    expect(request.request.method).toBe('GET');
    request.flush(itens);

    expect(result).toEqual(itens);
  });

  it('lê o histórico de um backend com GET', () => {
    let result: AuditoriaItem[] | undefined;

    service.doBackend(3).subscribe((response) => (result = response));

    const request = httpTesting.expectOne(`${apiUrl}/v1/auditoria/backends/3`);
    expect(request.request.method).toBe('GET');
    request.flush([]);

    expect(result).toEqual([]);
  });

  it('repassa o erro 404 de uma entidade sem histórico', () => {
    let status: number | undefined;

    service.doBackend(99).subscribe({ error: (e) => (status = e.status) });

    httpTesting
      .expectOne(`${apiUrl}/v1/auditoria/backends/99`)
      .flush(null, { status: 404, statusText: 'Not Found' });

    expect(status).toBe(404);
  });
});
