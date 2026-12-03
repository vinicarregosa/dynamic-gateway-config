import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BackendResponseDTO } from './backend.model';
import { BackendForm } from './backend-form';

const API_URL = 'http://localhost:3001';
const BACKENDS_URL = `${API_URL}/v1/backends`;

describe('BackendForm', () => {
  let fixture: ComponentFixture<BackendForm>;
  let httpTesting: HttpTestingController;
  let element: HTMLElement;

  const backendExistente: BackendResponseDTO = {
    id: 3,
    nome: 'Backend Clientes',
    descricao: 'Cadastro de clientes',
    versao: '3.0.0',
    gitlabId: 203,
    status: 'DOWN',
    ultimoStatus: 'DOWN',
    ambiente: 'PRD',
    responsavel: 'equipe-c',
    baseUrl: 'https://clientes.exemplo.local',
    urlRepo: 'https://git.exemplo.local/clientes',
    urlDocumentacao: '',
    urlLogs: '',
    urlHealthCheck: 'https://clientes.exemplo.local/health',
    apiNumero: 'API-003',
    stack: ['Java', 'Spring'],
    techTags: ['clientes'],
    detalhesErro: 'Falha simulada',
    dataUltimaVerificacao: '2026-12-03T10:00:00Z',
  };

  const botao = (texto: string) =>
    [...element.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes(texto),
    )!;
  const valorDe = (campo: string) =>
    element.querySelector<HTMLInputElement>(`input[formcontrolname="${campo}"]`)!.value;
  const textoDosAlertas = () =>
    [...element.querySelectorAll('[role="alert"]')].map((a) => a.textContent).join(' | ');
  const controles = () => fixture.componentInstance.form.controls;

  // Digita no campo e sai dele (blur), como o usuário faz.
  function digitar(campo: string, valor: string): void {
    const input = element.querySelector<HTMLInputElement>(`input[formcontrolname="${campo}"]`)!;
    input.value = valor;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
  }

  async function abrirNovo(): Promise<void> {
    await fixture.whenStable();
  }

  async function abrirEdicao(backend: BackendResponseDTO = backendExistente): Promise<void> {
    fixture.componentRef.setInput('id', backend.id);
    await fixture.whenStable();
    httpTesting.expectOne(`${BACKENDS_URL}/${backend.id}`).flush(backend);
    await fixture.whenStable();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [BackendForm],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BackendForm);
    element = fixture.nativeElement;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  describe('criação', () => {
    beforeEach(abrirNovo);

    it('mostra o título e abre o formulário sem pedir nada à API', () => {
      expect(element.querySelector('h2')?.textContent).toContain('Novo backend');
      httpTesting.expectNone(BACKENDS_URL);
    });

    it('só o nome é obrigatório; status e ambiente têm valor inicial', () => {
      expect(controles().nome.hasError('required')).toBe(true);
      for (const [campo, controle] of Object.entries(controles())) {
        if (campo !== 'nome') {
          expect(controle.valid, campo).toBe(true);
        }
      }
      expect(controles().status.value).toBe('UNKNOWN');
      expect(controles().ambiente.value).toBe('DEV');
    });

    it('não oferece os campos gerenciados pelo "verificar"', () => {
      for (const campo of ['ultimoStatus', 'detalhesErro', 'dataUltimaVerificacao']) {
        expect(element.querySelector(`[formcontrolname="${campo}"]`), campo).toBeNull();
      }
    });

    it('oferece os selects de status e ambiente com os valores do swagger', () => {
      expect(element.querySelectorAll('mat-select').length).toBe(2);
      expect(fixture.componentInstance['status']).toEqual(['UP', 'DOWN', 'DEGRADED', 'UNKNOWN']);
      expect(fixture.componentInstance['ambientes']).toEqual(['DEV', 'HML', 'PRD']);
    });

    it('bloqueia o envio sem nome e mostra a mensagem em português', async () => {
      botao('Salvar').click();
      await fixture.whenStable();

      httpTesting.expectNone(BACKENDS_URL);
      expect(element.querySelector('mat-error')?.textContent).toContain('Campo obrigatório');
    });

    it('limita o tamanho dos textos como no swagger', () => {
      const limites: [string, number][] = [
        ['nome', 100],
        ['descricao', 255],
        ['versao', 20],
        ['responsavel', 20],
        ['baseUrl', 255],
        ['urlRepo', 255],
        ['urlDocumentacao', 255],
        ['urlLogs', 255],
        ['urlHealthCheck', 255],
      ];
      for (const [campo, limite] of limites) {
        const controle = controles()[campo as 'nome'];
        controle.setValue('a'.repeat(limite));
        expect(controle.valid, `${campo} com ${limite}`).toBe(true);
        controle.setValue('a'.repeat(limite + 1));
        expect(controle.hasError('maxlength'), `${campo} com ${limite + 1}`).toBe(true);
      }
    });

    it('aceita só números inteiros no ID do GitLab', () => {
      controles().gitlabId.setValue(1.5);
      expect(controles().gitlabId.hasError('pattern')).toBe(true);
      controles().gitlabId.setValue(204);
      expect(controles().gitlabId.valid).toBe(true);
    });

    it('envia POST com só o nome: textos vazios como "", listas vazias e sem gitlabId', async () => {
      digitar('nome', 'Backend Novo');

      botao('Salvar').click();

      const pedido = httpTesting.expectOne(BACKENDS_URL);
      expect(pedido.request.method).toBe('POST');
      expect(pedido.request.body).toEqual({
        nome: 'Backend Novo',
        descricao: '',
        versao: '',
        status: 'UNKNOWN',
        ambiente: 'DEV',
        responsavel: '',
        baseUrl: '',
        urlRepo: '',
        urlDocumentacao: '',
        urlLogs: '',
        urlHealthCheck: '',
        apiNumero: '',
        stack: [],
        techTags: [],
      });
      // Nem sinal dos campos que o "verificar" cuida.
      expect(Object.keys(pedido.request.body)).not.toContain('ultimoStatus');
      expect(Object.keys(pedido.request.body)).not.toContain('detalhesErro');
      expect(Object.keys(pedido.request.body)).not.toContain('dataUltimaVerificacao');
      pedido.flush({ id: 4, nome: 'Backend Novo' });
    });

    it('converte stack e tags (texto separado por vírgula) em listas e envia o gitlabId como número', async () => {
      digitar('nome', 'Backend Novo');
      digitar('gitlabId', '204');
      digitar('stack', ' Java ,Spring,, ');
      digitar('techTags', 'api, pagamentos');
      digitar('apiNumero', 'API-004');

      botao('Salvar').click();

      const corpo = httpTesting.expectOne(BACKENDS_URL);
      expect(corpo.request.body).toMatchObject({
        gitlabId: 204,
        stack: ['Java', 'Spring'],
        techTags: ['api', 'pagamentos'],
        apiNumero: 'API-004',
      });
      corpo.flush({ id: 4, nome: 'Backend Novo' });
    });

    it('desabilita o Salvar durante o envio e evita envio duplo', async () => {
      digitar('nome', 'Backend Novo');

      botao('Salvar').click();
      await fixture.whenStable();

      expect(botao('Salvando').disabled).toBe(true);
      botao('Salvando').click();
      const pedido = httpTesting.expectOne(BACKENDS_URL);

      pedido.flush(null, { status: 500, statusText: 'Erro interno' });
      await fixture.whenStable();

      expect(botao('Salvar').disabled).toBe(false);
    });

    it('avisa o pai para voltar quando salva com sucesso', () => {
      const aoVoltar = vi.fn();
      fixture.componentInstance.voltar.subscribe(aoVoltar);
      digitar('nome', 'Backend Novo');

      botao('Salvar').click();
      expect(aoVoltar).not.toHaveBeenCalled();
      httpTesting.expectOne(BACKENDS_URL).flush({ id: 4, nome: 'Backend Novo' });

      expect(aoVoltar).toHaveBeenCalledTimes(1);
    });

    it('avisa o pai para voltar ao cancelar, sem enviar nada', () => {
      const aoVoltar = vi.fn();
      fixture.componentInstance.voltar.subscribe(aoVoltar);

      botao('Cancelar').click();

      expect(aoVoltar).toHaveBeenCalledTimes(1);
      httpTesting.expectNone(BACKENDS_URL);
    });

    it('mostra o erro 400 por campo (errors[]) e mantém o que foi digitado', async () => {
      digitar('nome', 'Backend Novo');
      digitar('descricao', 'minha descrição');
      digitar('stack', 'Java, Spring');

      botao('Salvar').click();
      httpTesting.expectOne(BACKENDS_URL).flush(
        {
          status: 400,
          message: 'Dados inválidos',
          timestamp: '2026-12-03T10:00:00Z',
          errors: [
            { campo: 'gitlabId', mensagem: 'Campo obrigatório' },
            { campo: 'versao', mensagem: 'Deve ter no máximo 20 caracteres' },
          ],
        },
        { status: 400, statusText: 'Bad Request' },
      );
      await fixture.whenStable();

      const alerta = element.querySelector('.backend-form__message--error[role="alert"]')!;
      expect(alerta.textContent).toContain('Dados inválidos');
      expect([...alerta.querySelectorAll('li')].map((li) => li.textContent?.trim())).toEqual([
        'gitlabId: Campo obrigatório',
        'versao: Deve ter no máximo 20 caracteres',
      ]);
      expect(valorDe('nome')).toBe('Backend Novo');
      expect(valorDe('descricao')).toBe('minha descrição');
      expect(valorDe('stack')).toBe('Java, Spring');
      expect(botao('Salvar').disabled).toBe(false);
    });

    it('mostra uma mensagem genérica quando o erro não é de validação', async () => {
      digitar('nome', 'Backend Novo');

      botao('Salvar').click();
      httpTesting.expectOne(BACKENDS_URL).flush(null, { status: 500, statusText: 'Erro interno' });
      await fixture.whenStable();

      expect(textoDosAlertas()).toContain('Não foi possível salvar o backend');
      expect(element.querySelectorAll('li').length).toBe(0);
      expect(valorDe('nome')).toBe('Backend Novo');
    });

    it('limpa o erro anterior ao tentar salvar de novo', async () => {
      digitar('nome', 'Backend Novo');
      botao('Salvar').click();
      httpTesting.expectOne(BACKENDS_URL).flush(null, { status: 500, statusText: 'Erro interno' });
      await fixture.whenStable();

      botao('Salvar').click();
      await fixture.whenStable();

      expect(textoDosAlertas()).not.toContain('Não foi possível salvar');
      httpTesting.expectOne(BACKENDS_URL).flush({ id: 4, nome: 'Backend Novo' });
    });
  });

  describe('edição', () => {
    it('carrega o backend e preenche o formulário, inclusive stack e tags como texto', async () => {
      await abrirEdicao();

      expect(element.querySelector('h2')?.textContent).toContain('Editar backend');
      expect(valorDe('nome')).toBe('Backend Clientes');
      expect(valorDe('gitlabId')).toBe('203');
      expect(valorDe('stack')).toBe('Java, Spring');
      expect(valorDe('techTags')).toBe('clientes');
      expect(controles().status.value).toBe('DOWN');
      expect(controles().ambiente.value).toBe('PRD');
    });

    it('envia PUT com os valores do formulário, sem os campos do "verificar"', async () => {
      await abrirEdicao();
      digitar('nome', 'Nome alterado');

      botao('Salvar').click();

      const pedido = httpTesting.expectOne(`${BACKENDS_URL}/3`);
      expect(pedido.request.method).toBe('PUT');
      expect(pedido.request.body).toEqual({
        nome: 'Nome alterado',
        descricao: 'Cadastro de clientes',
        versao: '3.0.0',
        gitlabId: 203,
        status: 'DOWN',
        ambiente: 'PRD',
        responsavel: 'equipe-c',
        baseUrl: 'https://clientes.exemplo.local',
        urlRepo: 'https://git.exemplo.local/clientes',
        urlDocumentacao: '',
        urlLogs: '',
        urlHealthCheck: 'https://clientes.exemplo.local/health',
        apiNumero: 'API-003',
        stack: ['Java', 'Spring'],
        techTags: ['clientes'],
      });
      pedido.flush({ ...backendExistente, nome: 'Nome alterado' });
    });

    it('permite apagar um texto na edição (vai como "")', async () => {
      await abrirEdicao();
      digitar('descricao', '');

      botao('Salvar').click();

      const pedido = httpTesting.expectOne(`${BACKENDS_URL}/3`);
      expect(pedido.request.body.descricao).toBe('');
      pedido.flush(backendExistente);
    });

    it('o que faltar na resposta vira o valor vazio (e status/ambiente padrão)', async () => {
      await abrirEdicao({ id: 5, nome: 'Mínimo' });

      expect(valorDe('nome')).toBe('Mínimo');
      expect(valorDe('descricao')).toBe('');
      expect(valorDe('gitlabId')).toBe('');
      expect(valorDe('stack')).toBe('');
      expect(controles().status.value).toBe('UNKNOWN');
      expect(controles().ambiente.value).toBe('DEV');
    });

    it('avisa o pai para voltar depois do PUT', async () => {
      const aoVoltar = vi.fn();
      fixture.componentInstance.voltar.subscribe(aoVoltar);
      await abrirEdicao();

      botao('Salvar').click();
      httpTesting.expectOne(`${BACKENDS_URL}/3`).flush(backendExistente);

      expect(aoVoltar).toHaveBeenCalledTimes(1);
    });

    it('mostra o erro 400 do PUT por campo e mantém os valores', async () => {
      await abrirEdicao();
      digitar('nome', 'Nome alterado');

      botao('Salvar').click();
      httpTesting.expectOne(`${BACKENDS_URL}/3`).flush(
        {
          status: 400,
          message: 'Dados inválidos',
          timestamp: '2026-12-03T10:00:00Z',
          errors: [{ campo: 'ambiente', mensagem: 'Deve ser um destes valores: DEV, HML, PRD' }],
        },
        { status: 400, statusText: 'Bad Request' },
      );
      await fixture.whenStable();

      const alerta = element.querySelector('.backend-form__message--error[role="alert"]')!;
      expect([...alerta.querySelectorAll('li')].map((li) => li.textContent?.trim())).toEqual([
        'ambiente: Deve ser um destes valores: DEV, HML, PRD',
      ]);
      expect(valorDe('nome')).toBe('Nome alterado');
      expect(valorDe('baseUrl')).toBe('https://clientes.exemplo.local');
      expect(botao('Salvar').disabled).toBe(false);
    });

    it('mostra a mensagem genérica quando o PUT responde 404 e mantém os valores', async () => {
      const aoVoltar = vi.fn();
      fixture.componentInstance.voltar.subscribe(aoVoltar);
      await abrirEdicao();
      digitar('nome', 'Nome alterado');

      botao('Salvar').click();
      httpTesting
        .expectOne(`${BACKENDS_URL}/3`)
        .flush(
          { status: 404, message: 'Backend não encontrado' },
          { status: 404, statusText: 'Not Found' },
        );
      await fixture.whenStable();

      expect(textoDosAlertas()).toContain('Não foi possível salvar o backend');
      expect(valorDe('nome')).toBe('Nome alterado');
      expect(aoVoltar).not.toHaveBeenCalled();
    });

    it('mostra um erro quando o backend não carrega e permite tentar de novo', async () => {
      fixture.componentRef.setInput('id', 3);
      await fixture.whenStable();
      httpTesting
        .expectOne(`${BACKENDS_URL}/3`)
        .flush(null, { status: 404, statusText: 'Not Found' });
      await fixture.whenStable();

      expect(textoDosAlertas()).toContain('Não foi possível carregar o backend');
      expect(element.querySelector('form')).toBeNull();

      botao('Tentar de novo').click();
      httpTesting.expectOne(`${BACKENDS_URL}/3`).flush(backendExistente);
      await fixture.whenStable();

      expect(valorDe('nome')).toBe('Backend Clientes');
      expect(element.querySelector('[role="alert"]')).toBeNull();
    });

    it('Voltar, no erro de carregamento, avisa o pai', async () => {
      const aoVoltar = vi.fn();
      fixture.componentInstance.voltar.subscribe(aoVoltar);
      fixture.componentRef.setInput('id', 3);
      await fixture.whenStable();
      httpTesting
        .expectOne(`${BACKENDS_URL}/3`)
        .flush(null, { status: 404, statusText: 'Not Found' });
      await fixture.whenStable();

      botao('Voltar').click();

      expect(aoVoltar).toHaveBeenCalledTimes(1);
    });
  });
});
