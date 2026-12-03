import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API_URL } from '../../api-url';
import { PluginAttribute } from './plugin.model';
import { PluginService } from './plugin.service';

describe('PluginService', () => {
  let service: PluginService;
  let httpTesting: HttpTestingController;
  let apiUrl: string;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(PluginService);
    httpTesting = TestBed.inject(HttpTestingController);
    apiUrl = TestBed.inject(API_URL);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('busca a lista de plugins', () => {
    const plugins = [{ id: 'kong', name: 'Kong' }];
    let result: unknown;

    service.getPlugins().subscribe((response) => (result = response));

    const request = httpTesting.expectOne(`${apiUrl}/plugins`);
    expect(request.request.method).toBe('GET');
    request.flush(plugins);

    expect(result).toEqual(plugins);
  });

  it('busca os atributos do plugin e devolve somente a lista', () => {
    const attributes: PluginAttribute[] = [
      { name: 'endpoint', type: 'url', values: [], default: '' },
    ];
    let result: PluginAttribute[] | undefined;

    service.getAttributes('kong').subscribe((response) => (result = response));

    const request = httpTesting.expectOne(`${apiUrl}/plugins/kong/attributes`);
    expect(request.request.method).toBe('GET');
    request.flush({ attributes });

    expect(result).toEqual(attributes);
  });
});

describe('PluginService com API_URL fornecido', () => {
  it('usa o endereço do token em vez do padrão', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: 'https://api.exemplo.com' },
      ],
    });
    const service = TestBed.inject(PluginService);
    const httpTesting = TestBed.inject(HttpTestingController);

    service.getPlugins().subscribe();

    httpTesting.expectOne('https://api.exemplo.com/plugins').flush([]);
    httpTesting.verify();
  });
});
