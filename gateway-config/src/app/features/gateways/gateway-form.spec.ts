import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { GatewayResponseDTO } from './gateway.model';
import { GatewayForm } from './gateway-form';

const API_URL = 'http://localhost:3001';
const BACKENDS_URL = `${API_URL}/v1/backends?page=0&size=100`;
const GATEWAYS_URL = `${API_URL}/v1/gateways`;
const KONG_URL = `${API_URL}/plugins/kong/attributes`;

describe('GatewayForm', () => {
  let fixture: ComponentFixture<GatewayForm>;
  let httpTesting: HttpTestingController;
  let element: HTMLElement;

  const paginaDeBackends = {
    content: [
      { id: 1, nome: 'Backend A' },
      { id: 2, nome: 'Backend B' },
    ],
    totalElements: 2,
    totalPages: 1,
    size: 100,
    number: 0,
    first: true,
    last: true,
    empty: false,
    numberOfElements: 2,
  };
  const plugins = [
    { id: 'kong', name: 'Kong' },
    { id: '3scale', name: '3scale' },
  ];
  const kongAttributes = [
    { name: 'endpoint', type: 'url', values: [], default: '' },
    {
      name: 'environment',
      type: 'select',
      values: ['development', 'production'],
      default: 'development',
    },
  ];
  const gatewayComPlugin: GatewayResponseDTO = {
    id: 1,
    nome: 'Gateway Pagamentos',
    enderecoIp: '192.168.1.10',
    ativo: true,
    contextPath: '/pagamentos',
    gitlabId: 101,
    tags: ['pagamento', 'producao'],
    porta: '8080',
    tentativasRetentativa: 3,
    host: 'gw-pag.internal',
    descricao: 'Gateway para pagamentos',
    urlMetricas: '',
    urlExterna: '',
    urlInterna: '',
    rateLimit: 1000,
    backendIds: [1, 2],
    plugin: 'kong',
    configuracao: { endpoint: 'https://kong-admin.empresa.com', environment: 'production' },
  };
  const { plugin: _plugin, configuracao: _configuracao, ...gatewaySemPlugin } = gatewayComPlugin;

  const botao = (texto: string) =>
    [...element.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes(texto),
    )!;
  const botoesDeProvedor = () =>
    element.querySelectorAll<HTMLButtonElement>('mat-action-list button');
  const valorDe = (campo: string) =>
    element.querySelector<HTMLInputElement>(`input[formcontrolname="${campo}"]`)!.value;
  const alertas = () => [...element.querySelectorAll('[role="alert"]')];
  const textoDosAlertas = () =>
    alertas()
      .map((a) => a.textContent)
      .join(' | ');
  const controles = () => fixture.componentInstance.form.controls;

  // O DynamicConfig liga o nome do campo por binding, então não há atributo `formcontrolname`:
  // o campo `endpoint` é o primeiro input dentro dele.
  const campoEndpoint = () => element.querySelector<HTMLInputElement>('app-dynamic-config input')!;

  // Digita no campo e sai dele (blur), como o usuário faz.
  function digitar(campo: string, valor: string): void {
    const input = element.querySelector<HTMLInputElement>(`input[formcontrolname="${campo}"]`)!;
    input.value = valor;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
  }

  async function abrirNovo(): Promise<void> {
    await fixture.whenStable();
    httpTesting.expectOne(BACKENDS_URL).flush(paginaDeBackends);
    httpTesting.expectOne(`${API_URL}/plugins`).flush(plugins);
    await fixture.whenStable();
  }

  // `provedores` diz como responde a lista de provedores (só pedida se o gateway tem plugin).
  async function abrirEdicao(
    gateway: GatewayResponseDTO,
    provedores: 'ok' | 'erro' = 'ok',
  ): Promise<void> {
    fixture.componentRef.setInput('id', gateway.id);
    await fixture.whenStable();
    httpTesting.expectOne(BACKENDS_URL).flush(paginaDeBackends);
    httpTesting.expectOne(`${GATEWAYS_URL}/${gateway.id}`).flush(gateway);
    await fixture.whenStable();

    if (!gateway.plugin) {
      return;
    }
    const pedidoDeProvedores = httpTesting.expectOne(`${API_URL}/plugins`);
    if (provedores === 'erro') {
      pedidoDeProvedores.flush(null, { status: 500, statusText: 'Erro interno' });
    } else {
      pedidoDeProvedores.flush(plugins);
      if (plugins.some(({ id }) => id === gateway.plugin)) {
        httpTesting
          .expectOne(`${API_URL}/plugins/${gateway.plugin}/attributes`)
          .flush({ attributes: kongAttributes });
      }
    }
    await fixture.whenStable();
  }

  // Só nome e context path são obrigatórios no formulário (backendIds pode ficar vazio).
  function preencherObrigatorios(): void {
    digitar('nome', 'Gateway Novo');
    digitar('contextPath', '/novo');
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [GatewayForm],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(GatewayForm);
    element = fixture.nativeElement;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  describe('validação dos campos comuns', () => {
    beforeEach(abrirNovo);

    it('exige nome e context path, mas aceita a lista de backends vazia', async () => {
      expect(controles().nome.hasError('required')).toBe(true);
      expect(controles().contextPath.hasError('required')).toBe(true);
      expect(controles().backendIds.value).toEqual([]);
      expect(controles().backendIds.valid).toBe(true);
      expect(controles().descricao.valid).toBe(true);
    });

    it('limita o tamanho dos textos como no swagger', () => {
      digitar('nome', 'a'.repeat(101));
      digitar('contextPath', 'a'.repeat(151));
      digitar('host', 'a'.repeat(151));
      digitar('descricao', 'a'.repeat(256));
      digitar('urlMetricas', 'a'.repeat(256));

      expect(controles().nome.hasError('maxlength')).toBe(true);
      expect(controles().contextPath.hasError('maxlength')).toBe(true);
      expect(controles().host.hasError('maxlength')).toBe(true);
      expect(controles().descricao.hasError('maxlength')).toBe(true);
      expect(controles().urlMetricas.hasError('maxlength')).toBe(true);

      digitar('nome', 'a'.repeat(100));
      expect(controles().nome.valid).toBe(true);
    });

    it('exige porta com exatamente 4 caracteres, mas aceita vazia', async () => {
      digitar('porta', '123');
      expect(controles().porta.invalid).toBe(true);
      digitar('porta', '12345');
      expect(controles().porta.invalid).toBe(true);
      digitar('porta', '1234');
      expect(controles().porta.valid).toBe(true);
      digitar('porta', '');
      expect(controles().porta.valid).toBe(true);

      digitar('porta', '12');
      await fixture.whenStable();
      expect(element.querySelector('mat-error')?.textContent).toContain('exatamente 4');
    });

    it('valida o endereço IPv4', () => {
      digitar('enderecoIp', '999.1.1.1');
      expect(controles().enderecoIp.invalid).toBe(true);
      digitar('enderecoIp', '192.168.1');
      expect(controles().enderecoIp.invalid).toBe(true);
      digitar('enderecoIp', '192.168.1.10');
      expect(controles().enderecoIp.valid).toBe(true);
    });

    it('limita tentativas de retentativa de 0 a 10', () => {
      digitar('tentativasRetentativa', '-1');
      expect(controles().tentativasRetentativa.hasError('min')).toBe(true);
      digitar('tentativasRetentativa', '11');
      expect(controles().tentativasRetentativa.hasError('max')).toBe(true);
      digitar('tentativasRetentativa', '1.5');
      expect(controles().tentativasRetentativa.hasError('pattern')).toBe(true);
      digitar('tentativasRetentativa', '0');
      expect(controles().tentativasRetentativa.valid).toBe(true);
      digitar('tentativasRetentativa', '10');
      expect(controles().tentativasRetentativa.valid).toBe(true);
    });

    it('limita o rate limit de 1 a 10000', () => {
      digitar('rateLimit', '0');
      expect(controles().rateLimit.hasError('min')).toBe(true);
      digitar('rateLimit', '10001');
      expect(controles().rateLimit.hasError('max')).toBe(true);
      digitar('rateLimit', '1');
      expect(controles().rateLimit.valid).toBe(true);
      digitar('rateLimit', '10000');
      expect(controles().rateLimit.valid).toBe(true);
    });

    it('aceita só números inteiros no ID do GitLab', () => {
      digitar('gitlabId', '10.5');
      expect(controles().gitlabId.invalid).toBe(true);
      digitar('gitlabId', '105');
      expect(controles().gitlabId.valid).toBe(true);
    });

    it('limita cada tag a 100 caracteres', () => {
      digitar('tags', `ok, ${'a'.repeat(101)}`);
      expect(controles().tags.hasError('tagLonga')).toBe(true);
      digitar('tags', `ok, ${'a'.repeat(100)}`);
      expect(controles().tags.valid).toBe(true);
    });
  });

  describe('criação', () => {
    beforeEach(abrirNovo);

    it('bloqueia o envio sem os obrigatórios e mostra as mensagens em português', async () => {
      botao('Salvar').click();
      await fixture.whenStable();

      httpTesting.expectNone(GATEWAYS_URL);
      const mensagens = [...element.querySelectorAll('mat-error')].map((e) => e.textContent);
      expect(mensagens).toEqual(['Campo obrigatório.', 'Campo obrigatório.']);
      expect(controles().nome.touched).toBe(true);
    });

    it('não envia quando algum campo comum é inválido', async () => {
      preencherObrigatorios();
      digitar('porta', '12');
      botao('Salvar').click();
      await fixture.whenStable();

      httpTesting.expectNone(GATEWAYS_URL);
    });

    it('lista os backends no seletor e mostra os escolhidos', async () => {
      controles().backendIds.setValue([2]);
      await fixture.whenStable();

      expect(element.querySelector('mat-select')?.textContent).toContain('Backend B');
    });

    it('com o seletor de backends vazio, envia o POST com backendIds: []', async () => {
      preencherObrigatorios();
      botao('Salvar').click();

      const pedido = httpTesting.expectOne(GATEWAYS_URL);
      expect(pedido.request.method).toBe('POST');
      expect(pedido.request.body.backendIds).toEqual([]);
      pedido.flush({ id: 9, nome: 'Gateway Novo' });
    });

    it('envia plugin e configuracao quando há provedor escolhido', async () => {
      preencherObrigatorios();
      controles().backendIds.setValue([1]);
      botoesDeProvedor()[0].click();
      httpTesting.expectOne(KONG_URL).flush({ attributes: kongAttributes });
      await fixture.whenStable();
      campoEndpoint().value = 'https://kong.exemplo.local';
      campoEndpoint().dispatchEvent(new Event('input'));

      botao('Salvar').click();

      const pedido = httpTesting.expectOne(GATEWAYS_URL);
      expect(pedido.request.method).toBe('POST');
      expect(pedido.request.body).toMatchObject({
        nome: 'Gateway Novo',
        contextPath: '/novo',
        backendIds: [1],
        plugin: 'kong',
        configuracao: { endpoint: 'https://kong.exemplo.local', environment: 'development' },
      });
      pedido.flush({ id: 9, nome: 'Gateway Novo' });
    });

    it('sem provedor, não envia plugin nem configuracao nem opcionais vazios', async () => {
      preencherObrigatorios();
      digitar('tags', 'pagamento, , producao ,');
      digitar('rateLimit', '500');

      botao('Salvar').click();

      const pedido = httpTesting.expectOne(GATEWAYS_URL);
      const corpo = pedido.request.body;
      expect(pedido.request.method).toBe('POST');
      expect(corpo).not.toHaveProperty('plugin');
      expect(corpo).not.toHaveProperty('configuracao');
      expect(corpo.nome).toBe('Gateway Novo');
      expect(corpo.tags).toEqual(['pagamento', 'producao']);
      expect(corpo.rateLimit).toBe(500);
      expect(corpo.ativo).toBe(true);
      expect(corpo.enderecoIp).toBeUndefined();
      expect(corpo.porta).toBeUndefined();
      expect(corpo.descricao).toBeUndefined();
      expect(corpo.gitlabId).toBeUndefined();
      pedido.flush({ id: 9, nome: 'Gateway Novo' });
    });

    it('não envia enquanto os campos do provedor escolhido ainda não carregaram', async () => {
      preencherObrigatorios();
      botoesDeProvedor()[0].click();
      const campos = httpTesting.expectOne(KONG_URL);

      botao('Salvar').click();
      await fixture.whenStable();

      httpTesting.expectNone(GATEWAYS_URL);
      expect(textoDosAlertas()).toContain('ainda não carregaram');
      campos.flush({ attributes: kongAttributes });
    });

    it('desabilita o Salvar durante o envio e evita envio duplo', async () => {
      preencherObrigatorios();

      botao('Salvar').click();
      await fixture.whenStable();

      expect(botao('Salvando').disabled).toBe(true);
      botao('Salvando').click();
      const pedido = httpTesting.expectOne(GATEWAYS_URL);

      pedido.flush(null, { status: 500, statusText: 'Erro interno' });
      await fixture.whenStable();

      expect(botao('Salvar').disabled).toBe(false);
    });

    it('avisa o pai para voltar quando salva com sucesso', async () => {
      const aoVoltar = vi.fn();
      fixture.componentInstance.voltar.subscribe(aoVoltar);
      preencherObrigatorios();

      botao('Salvar').click();
      expect(aoVoltar).not.toHaveBeenCalled();
      httpTesting.expectOne(GATEWAYS_URL).flush({ id: 9, nome: 'Gateway Novo' });

      expect(aoVoltar).toHaveBeenCalledTimes(1);
    });

    it('avisa o pai para voltar ao cancelar, sem enviar nada', () => {
      const aoVoltar = vi.fn();
      fixture.componentInstance.voltar.subscribe(aoVoltar);

      botao('Cancelar').click();

      expect(aoVoltar).toHaveBeenCalledTimes(1);
      httpTesting.expectNone(GATEWAYS_URL);
    });

    it('mostra o erro 400 do servidor, com os erros por campo, e mantém o que foi digitado', async () => {
      preencherObrigatorios();
      digitar('descricao', 'minha descrição');

      botao('Salvar').click();
      httpTesting.expectOne(GATEWAYS_URL).flush(
        {
          status: 400,
          message: 'Dados inválidos',
          timestamp: '2026-01-01T00:00:00Z',
          errors: [
            { campo: 'contextPath', mensagem: 'Já existe um gateway com esse caminho' },
            { campo: 'configuracao.endpoint', mensagem: 'Deve ser uma URL válida' },
          ],
        },
        { status: 400, statusText: 'Bad Request' },
      );
      await fixture.whenStable();

      const alerta = element.querySelector('.gateway-form__message--error[role="alert"]')!;
      expect(alerta.textContent).toContain('Dados inválidos');
      const itens = [...alerta.querySelectorAll('li')].map((li) => li.textContent?.trim());
      expect(itens).toEqual([
        'contextPath: Já existe um gateway com esse caminho',
        'configuracao.endpoint: Deve ser uma URL válida',
      ]);
      expect(valorDe('nome')).toBe('Gateway Novo');
      expect(valorDe('contextPath')).toBe('/novo');
      expect(valorDe('descricao')).toBe('minha descrição');
      expect(botao('Salvar').disabled).toBe(false);
    });

    it('mostra uma mensagem genérica quando o erro não é de validação', async () => {
      preencherObrigatorios();

      botao('Salvar').click();
      httpTesting.expectOne(GATEWAYS_URL).flush(null, { status: 500, statusText: 'Erro interno' });
      await fixture.whenStable();

      expect(textoDosAlertas()).toContain('Não foi possível salvar o gateway');
      expect(element.querySelectorAll('li').length).toBe(0);
      expect(valorDe('nome')).toBe('Gateway Novo');
    });

    it('limpa o erro anterior ao tentar salvar de novo', async () => {
      preencherObrigatorios();
      botao('Salvar').click();
      httpTesting.expectOne(GATEWAYS_URL).flush(null, { status: 500, statusText: 'Erro interno' });
      await fixture.whenStable();

      botao('Salvar').click();
      await fixture.whenStable();

      expect(textoDosAlertas()).not.toContain('Não foi possível salvar');
      httpTesting.expectOne(GATEWAYS_URL).flush({ id: 9, nome: 'Gateway Novo' });
    });
  });

  describe('edição', () => {
    it('carrega o gateway, preenche o formulário e o provedor, e envia um PUT', async () => {
      await abrirEdicao(gatewayComPlugin);

      expect(element.querySelector('h2')?.textContent).toContain('Editar gateway');
      expect(valorDe('nome')).toBe('Gateway Pagamentos');
      expect(valorDe('enderecoIp')).toBe('192.168.1.10');
      expect(valorDe('porta')).toBe('8080');
      expect(valorDe('gitlabId')).toBe('101');
      expect(valorDe('tags')).toBe('pagamento, producao');
      expect(controles().backendIds.value).toEqual([1, 2]);
      expect(element.querySelector('mat-select')?.textContent).toContain('Backend A');
      expect(campoEndpoint().value).toBe('https://kong-admin.empresa.com');

      digitar('nome', 'Gateway Pagamentos v2');
      botao('Salvar').click();

      const pedido = httpTesting.expectOne(`${GATEWAYS_URL}/1`);
      expect(pedido.request.method).toBe('PUT');
      expect(pedido.request.body).toMatchObject({
        nome: 'Gateway Pagamentos v2',
        contextPath: '/pagamentos',
        backendIds: [1, 2],
        tags: ['pagamento', 'producao'],
        gitlabId: 101,
        descricao: 'Gateway para pagamentos',
        urlMetricas: '',
        plugin: 'kong',
        configuracao: { endpoint: 'https://kong-admin.empresa.com', environment: 'production' },
      });
      pedido.flush(gatewayComPlugin);
    });

    it('sem backendIds na resposta (como no swagger), usa os ids de backends no seletor e no PUT', async () => {
      const { backendIds: _backendIds, ...semBackendIds } = gatewaySemPlugin;
      await abrirEdicao({ ...semBackendIds, backends: [{ id: 2 }] });

      expect(controles().backendIds.value).toEqual([2]);
      expect(element.querySelector('mat-select')?.textContent).toContain('Backend B');

      botao('Salvar').click();

      const pedido = httpTesting.expectOne(`${GATEWAYS_URL}/1`);
      expect(pedido.request.body.backendIds).toEqual([2]);
      pedido.flush(gatewaySemPlugin);
    });

    it('edita o gateway 3 da semente (backendIds vazio) e envia o PUT com backendIds: []', async () => {
      await abrirEdicao({
        id: 3,
        nome: 'Gateway Relatorios',
        ativo: false,
        contextPath: '/relatorios',
        backendIds: [],
      });

      expect(controles().backendIds.value).toEqual([]);
      digitar('nome', 'Gateway Relatorios v2');
      botao('Salvar').click();

      const pedido = httpTesting.expectOne(`${GATEWAYS_URL}/3`);
      expect(pedido.request.method).toBe('PUT');
      expect(pedido.request.body).toMatchObject({
        nome: 'Gateway Relatorios v2',
        backendIds: [],
      });
      pedido.flush({ id: 3, nome: 'Gateway Relatorios v2' });
    });

    it('permite apagar um texto opcional na edição', async () => {
      await abrirEdicao(gatewayComPlugin);

      digitar('descricao', '');
      botao('Salvar').click();

      const pedido = httpTesting.expectOne(`${GATEWAYS_URL}/1`);
      expect(pedido.request.body.descricao).toBe('');
      pedido.flush(gatewayComPlugin);
    });

    it('envia tentativasRetentativa 0 como 0 (não descarta o zero)', async () => {
      await abrirEdicao({ ...gatewaySemPlugin, tentativasRetentativa: 0 });
      expect(valorDe('tentativasRetentativa')).toBe('0');

      botao('Salvar').click();

      const pedido = httpTesting.expectOne(`${GATEWAYS_URL}/1`);
      expect(pedido.request.body.tentativasRetentativa).toBe(0);
      pedido.flush(gatewaySemPlugin);
    });

    it('mostra o erro 400 do PUT, com os erros por campo, e mantém os valores', async () => {
      await abrirEdicao(gatewaySemPlugin);
      digitar('nome', 'Nome alterado');

      botao('Salvar').click();
      httpTesting.expectOne(`${GATEWAYS_URL}/1`).flush(
        {
          status: 400,
          message: 'Dados inválidos',
          timestamp: '2026-01-01T00:00:00Z',
          errors: [{ campo: 'nome', mensagem: 'Já existe um gateway com esse nome' }],
        },
        { status: 400, statusText: 'Bad Request' },
      );
      await fixture.whenStable();

      const alerta = element.querySelector('.gateway-form__message--error[role="alert"]')!;
      expect(alerta.textContent).toContain('Dados inválidos');
      expect([...alerta.querySelectorAll('li')].map((li) => li.textContent?.trim())).toEqual([
        'nome: Já existe um gateway com esse nome',
      ]);
      expect(valorDe('nome')).toBe('Nome alterado');
      expect(valorDe('contextPath')).toBe('/pagamentos');
      expect(botao('Salvar').disabled).toBe(false);
    });

    it('mostra a mensagem genérica quando o PUT responde 404 e mantém os valores', async () => {
      const aoVoltar = vi.fn();
      fixture.componentInstance.voltar.subscribe(aoVoltar);
      await abrirEdicao(gatewaySemPlugin);
      digitar('nome', 'Nome alterado');

      botao('Salvar').click();
      httpTesting
        .expectOne(`${GATEWAYS_URL}/1`)
        .flush(
          { status: 404, message: 'Gateway não encontrado' },
          { status: 404, statusText: 'Not Found' },
        );
      await fixture.whenStable();

      expect(textoDosAlertas()).toContain('Não foi possível salvar o gateway');
      expect(element.querySelectorAll('li').length).toBe(0);
      expect(valorDe('nome')).toBe('Nome alterado');
      expect(botao('Salvar').disabled).toBe(false);
      expect(aoVoltar).not.toHaveBeenCalled();
    });

    it('mantém o provedor bloqueado, sem permitir trocar', async () => {
      await abrirEdicao(gatewayComPlugin);

      expect(botoesDeProvedor().length).toBe(2);
      expect([...botoesDeProvedor()].every((b) => b.disabled)).toBe(true);
      botoesDeProvedor()[1].click();
      httpTesting.expectNone(`${API_URL}/plugins/3scale/attributes`);
    });

    it('avisa o pai para voltar depois do PUT', async () => {
      const aoVoltar = vi.fn();
      fixture.componentInstance.voltar.subscribe(aoVoltar);
      await abrirEdicao(gatewayComPlugin);

      botao('Salvar').click();
      httpTesting.expectOne(`${GATEWAYS_URL}/1`).flush(gatewayComPlugin);

      expect(aoVoltar).toHaveBeenCalledTimes(1);
    });

    it('sem plugin no gateway, não mostra o provedor e não envia plugin nem configuracao', async () => {
      await abrirEdicao(gatewaySemPlugin);

      expect(element.querySelector('app-dynamic-config')).toBeNull();
      expect(element.textContent).toContain('Este gateway não tem provedor configurado');
      expect(valorDe('nome')).toBe('Gateway Pagamentos');

      botao('Salvar').click();

      const pedido = httpTesting.expectOne(`${GATEWAYS_URL}/1`);
      expect(pedido.request.method).toBe('PUT');
      expect(pedido.request.body).not.toHaveProperty('plugin');
      expect(pedido.request.body).not.toHaveProperty('configuracao');
      pedido.flush(gatewaySemPlugin);
    });

    it('avisa quando a lista de provedores falha e ainda deixa salvar o resto', async () => {
      await abrirEdicao(gatewayComPlugin, 'erro');

      expect(textoDosAlertas()).toContain('Não foi possível carregar o provedor "kong"');

      digitar('nome', 'Outro nome');
      botao('Salvar').click();

      const pedido = httpTesting.expectOne(`${GATEWAYS_URL}/1`);
      expect(pedido.request.body.nome).toBe('Outro nome');
      expect(pedido.request.body).not.toHaveProperty('plugin');
      expect(pedido.request.body).not.toHaveProperty('configuracao');
      pedido.flush(gatewayComPlugin);
    });

    it('avisa quando o provedor do gateway não existe na lista', async () => {
      await abrirEdicao({ ...gatewayComPlugin, plugin: 'desconhecido' });

      expect(textoDosAlertas()).toContain('Não foi possível carregar o provedor "desconhecido"');
    });

    it('avisa quando os campos do provedor do gateway não carregam', async () => {
      fixture.componentRef.setInput('id', 1);
      await fixture.whenStable();
      httpTesting.expectOne(BACKENDS_URL).flush(paginaDeBackends);
      httpTesting.expectOne(`${GATEWAYS_URL}/1`).flush(gatewayComPlugin);
      await fixture.whenStable();
      httpTesting.expectOne(`${API_URL}/plugins`).flush(plugins);
      httpTesting.expectOne(KONG_URL).flush(null, { status: 500, statusText: 'Erro interno' });
      await fixture.whenStable();

      expect(textoDosAlertas()).toContain('Não foi possível carregar o provedor "kong"');
    });

    it('não mostra o aviso do provedor quando tudo carrega bem', async () => {
      await abrirEdicao(gatewayComPlugin);

      expect(textoDosAlertas()).not.toContain('provedor');
    });

    it('mostra um erro quando o gateway não carrega e permite tentar de novo', async () => {
      fixture.componentRef.setInput('id', 99);
      await fixture.whenStable();
      httpTesting.expectOne(BACKENDS_URL).flush(paginaDeBackends);
      httpTesting
        .expectOne(`${GATEWAYS_URL}/99`)
        .flush(
          { status: 404, message: 'Gateway não encontrado' },
          { status: 404, statusText: 'Not Found' },
        );
      await fixture.whenStable();

      expect(textoDosAlertas()).toContain('Não foi possível carregar o gateway');
      expect(element.querySelector('input')).toBeNull();

      botao('Tentar de novo').click();
      httpTesting.expectOne(`${GATEWAYS_URL}/99`).flush(gatewaySemPlugin);
      await fixture.whenStable();

      expect(valorDe('nome')).toBe('Gateway Pagamentos');
    });

    it('Voltar, no erro de carregamento, avisa o pai', async () => {
      const aoVoltar = vi.fn();
      fixture.componentInstance.voltar.subscribe(aoVoltar);
      fixture.componentRef.setInput('id', 99);
      await fixture.whenStable();
      httpTesting.expectOne(BACKENDS_URL).flush(paginaDeBackends);
      httpTesting
        .expectOne(`${GATEWAYS_URL}/99`)
        .flush(null, { status: 404, statusText: 'Not Found' });
      await fixture.whenStable();

      botao('Voltar').click();

      expect(aoVoltar).toHaveBeenCalledTimes(1);
    });
  });

  it('avisa quando a lista de backends não carrega', async () => {
    await fixture.whenStable();
    httpTesting.expectOne(BACKENDS_URL).flush(null, { status: 500, statusText: 'Erro interno' });
    httpTesting.expectOne(`${API_URL}/plugins`).flush(plugins);
    await fixture.whenStable();

    expect(textoDosAlertas()).toContain('Não foi possível carregar os backends');
  });
});
