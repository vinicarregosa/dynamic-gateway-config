import { loadConfig } from './config';

describe('loadConfig', () => {
  // Simula o fetch devolvendo `corpo` como JSON.
  function simularFetch(corpo: unknown, resposta: { ok?: boolean; status?: number } = {}) {
    const fetchSimulado = vi.fn().mockResolvedValue({
      ok: resposta.ok ?? true,
      status: resposta.status ?? 200,
      json: async () => corpo,
    });
    vi.stubGlobal('fetch', fetchSimulado);
    return fetchSimulado;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('devolve o apiUrl quando o config.json é válido', async () => {
    simularFetch({ apiUrl: 'http://localhost:3001' });

    expect(await loadConfig()).toEqual({ apiUrl: 'http://localhost:3001' });
  });

  it('aceita https', async () => {
    simularFetch({ apiUrl: 'https://api.exemplo.com.br' });

    expect(await loadConfig()).toEqual({ apiUrl: 'https://api.exemplo.com.br' });
  });

  it('remove a barra final, porque os serviços acrescentam o caminho', async () => {
    simularFetch({ apiUrl: 'http://localhost:3001//' });

    expect(await loadConfig()).toEqual({ apiUrl: 'http://localhost:3001' });
  });

  it('pede o config.json ao lado do script, com cache "no-cache"', async () => {
    const fetchSimulado = simularFetch({ apiUrl: 'http://localhost:3001' });

    await loadConfig();

    const [endereco, opcoes] = fetchSimulado.mock.calls[0];
    expect(String(endereco)).toMatch(/\/config\.json$/);
    expect(opcoes).toEqual({ cache: 'no-cache' });
  });

  it('falha quando a resposta não é ok', async () => {
    simularFetch({ apiUrl: 'http://localhost:3001' }, { ok: false, status: 404 });

    await expect(loadConfig()).rejects.toThrow('HTTP 404');
  });

  it('falha quando o JSON não tem apiUrl', async () => {
    simularFetch({});

    await expect(loadConfig()).rejects.toThrow('ausente ou vazio');
  });

  it('falha quando o JSON é null', async () => {
    simularFetch(null);

    await expect(loadConfig()).rejects.toThrow('ausente ou vazio');
  });

  it('falha quando apiUrl não é texto', async () => {
    simularFetch({ apiUrl: 3001 });

    await expect(loadConfig()).rejects.toThrow('ausente ou vazio');
  });

  it('falha quando apiUrl é vazio', async () => {
    simularFetch({ apiUrl: '' });

    await expect(loadConfig()).rejects.toThrow('ausente ou vazio');
  });

  it('falha quando apiUrl não é um endereço', async () => {
    simularFetch({ apiUrl: 'localhost' });

    await expect(loadConfig()).rejects.toThrow('não é um endereço válido');
  });

  it.each(['localhost:3001', 'ftp://localhost:3001', '/v1'])(
    'falha quando apiUrl "%s" não usa http nem https',
    async (apiUrl) => {
      simularFetch({ apiUrl });

      await expect(loadConfig()).rejects.toThrow();
    },
  );
});
