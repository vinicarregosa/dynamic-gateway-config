// Testes de ponta a ponta do mock: sobe o server.mjs como processo filho e faz pedidos HTTP reais.
// Só módulos nativos do Node (node:test, fetch global). Rode com `node --test`.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PASTA = fileURLToPath(new URL('.', import.meta.url));
const backendsDoArquivo = JSON.parse(readFileSync(join(PASTA, 'data/backends.json'), 'utf8'));

// Pede uma porta ao sistema (listen(0)), anota qual foi e fecha: o servidor do teste usa essa porta.
async function portaLivre() {
    const servidor = net.createServer();
    await new Promise((resolve) => servidor.listen(0, resolve));
    const { port } = servidor.address();
    await new Promise((resolve) => servidor.close(resolve));
    return port;
}

// Sobe o server.mjs que está em `pasta` e espera ele avisar que está escutando.
// Devolve o endereço, o PID (para derrubar depois) e uma promessa que resolve quando o processo sai.
async function iniciarServidor(pasta) {
    const porta = await portaLivre();
    const filho = spawn(process.execPath, [join(pasta, 'server.mjs')], {
        env: { ...process.env, PORT: String(porta) },
        stdio: ['ignore', 'pipe', 'inherit'],
    });
    const encerrado = new Promise((resolve) => filho.once('exit', resolve));
    const pid = filho.pid;

    try {
        await new Promise((resolve, reject) => {
            const limite = setTimeout(() => reject(new Error('o servidor não ficou pronto em 5 s')), 5000);
            filho.once('error', reject);
            encerrado.then((codigo) => reject(new Error(`o servidor saiu antes de ficar pronto (código ${codigo})`)));
            filho.stdout.on('data', (dados) => {
                if (String(dados).includes('Mock server em')) {
                    clearTimeout(limite);
                    resolve();
                }
            });
        });
    } catch (erro) {
        process.kill(pid);
        throw erro;
    }
    return { url: `http://localhost:${porta}`, pid, encerrado };
}

async function derrubar(servidor) {
    process.kill(servidor.pid);
    await servidor.encerrado;
}

// Faz o pedido e devolve status, cabeçalhos, texto bruto e o JSON (se houver corpo).
// `corpo` é enviado como está (texto), para dar para mandar JSON quebrado.
async function pedir(servidor, metodo, caminho, corpo) {
    const resposta = await fetch(servidor.url + caminho, {
        method: metodo,
        headers: corpo === undefined ? {} : { 'Content-Type': 'application/json' },
        body: corpo,
    });
    const texto = await resposta.text();
    return {
        status: resposta.status,
        headers: resposta.headers,
        texto,
        json: texto === '' ? undefined : JSON.parse(texto),
    };
}

const gatewayMinimo = { nome: 'Gateway de teste', contextPath: '/teste', backendIds: [1] };

describe('mock-server (processo filho)', () => {
    let servidor;

    before(async () => {
        servidor = await iniciarServidor(PASTA);
    });
    after(() => derrubar(servidor));

    const get = (caminho) => pedir(servidor, 'GET', caminho);
    const enviar = (metodo, caminho, objeto) => pedir(servidor, metodo, caminho, JSON.stringify(objeto));
    // Cria um gateway novo só para o teste que o chama, para os testes não dependerem uns dos outros.
    async function criarGateway(extra = {}) {
        const resposta = await enviar('POST', '/v1/gateways', { ...gatewayMinimo, ...extra });
        assert.equal(resposta.status, 200);
        return resposta.json;
    }

    describe('erros 400', () => {
        test('POST de gateway com JSON inválido', async () => {
            const resposta = await pedir(servidor, 'POST', '/v1/gateways', '{quebrado');
            assert.equal(resposta.status, 400);
            assert.equal(resposta.json.message, 'JSON inválido');
            assert.equal(resposta.json.status, 400);
        });

        test('PUT de gateway com JSON inválido', async () => {
            const resposta = await pedir(servidor, 'PUT', '/v1/gateways/1', '{quebrado');
            assert.equal(resposta.status, 400);
            assert.equal(resposta.json.message, 'JSON inválido');
        });

        test('POST de backend com JSON inválido', async () => {
            const resposta = await pedir(servidor, 'POST', '/v1/backends', '{quebrado');
            assert.equal(resposta.status, 400);
            assert.equal(resposta.json.message, 'JSON inválido');
        });

        test('POST de gateway com backendId inexistente', async () => {
            const resposta = await enviar('POST', '/v1/gateways', { ...gatewayMinimo, backendIds: [1, 999] });
            assert.equal(resposta.status, 400);
            assert.deepEqual(resposta.json.errors, [
                { campo: 'backendIds', mensagem: 'Backend não encontrado: 999' },
            ]);
        });

        test('PUT de gateway com backendId inexistente não altera o gateway', async () => {
            const criado = await criarGateway();
            const resposta = await enviar('PUT', `/v1/gateways/${criado.id}`, { backendIds: [999] });
            assert.equal(resposta.status, 400);
            assert.equal(resposta.json.errors[0].campo, 'backendIds');

            const depois = await get(`/v1/gateways/${criado.id}`);
            assert.deepEqual(depois.json.backendIds, [1]);
        });

        test('POST de gateway inválido devolve os erros por campo', async () => {
            const resposta = await enviar('POST', '/v1/gateways', {});
            assert.equal(resposta.status, 400);
            assert.deepEqual(
                resposta.json.errors.map(({ campo }) => campo),
                ['nome', 'contextPath', 'backendIds'],
            );
        });
    });

    describe('404 para id inexistente', () => {
        test('GET', async () => {
            const resposta = await get('/v1/gateways/9999');
            assert.equal(resposta.status, 404);
            assert.equal(resposta.json.message, 'Gateway não encontrado');
        });

        test('GET com id que não é número', async () => {
            assert.equal((await get('/v1/gateways/abc')).status, 404);
        });

        test('PUT', async () => {
            const resposta = await enviar('PUT', '/v1/gateways/9999', { nome: 'x' });
            assert.equal(resposta.status, 404);
        });

        test('DELETE', async () => {
            const resposta = await pedir(servidor, 'DELETE', '/v1/gateways/9999');
            assert.equal(resposta.status, 404);
        });

        test('PATCH ativar e desativar', async () => {
            assert.equal((await pedir(servidor, 'PATCH', '/v1/gateways/9999/ativar')).status, 404);
            assert.equal((await pedir(servidor, 'PATCH', '/v1/gateways/9999/desativar')).status, 404);
        });

        test('GET de backend', async () => {
            const resposta = await get('/v1/backends/9999');
            assert.equal(resposta.status, 404);
            assert.equal(resposta.json.message, 'Backend não encontrado');
        });

        test('rota que não existe', async () => {
            assert.equal((await get('/nao-existe')).status, 404);
        });
    });

    describe('DELETE e PATCH', () => {
        test('DELETE responde 200 com corpo vazio e o gateway some', async () => {
            const criado = await criarGateway();

            const resposta = await pedir(servidor, 'DELETE', `/v1/gateways/${criado.id}`);
            assert.equal(resposta.status, 200);
            assert.equal(resposta.texto, '');

            assert.equal((await get(`/v1/gateways/${criado.id}`)).status, 404);
        });

        test('PATCH desativar e ativar mudam o campo ativo e devolvem o gateway', async () => {
            const criado = await criarGateway({ ativo: true });

            const desativado = await pedir(servidor, 'PATCH', `/v1/gateways/${criado.id}/desativar`);
            assert.equal(desativado.status, 200);
            assert.equal(desativado.json.id, criado.id);
            assert.equal(desativado.json.ativo, false);
            assert.equal((await get(`/v1/gateways/${criado.id}`)).json.ativo, false);

            const ativado = await pedir(servidor, 'PATCH', `/v1/gateways/${criado.id}/ativar`);
            assert.equal(ativado.status, 200);
            assert.equal(ativado.json.ativo, true);
            assert.equal((await get(`/v1/gateways/${criado.id}`)).json.ativo, true);
        });
    });

    describe('POST de gateway', () => {
        // Comportamento ATUAL: o mock não aplica valor padrão a `ativo`; sem ele, o campo não existe
        // no gateway guardado (a lista mostra "Inativo"). Está no relatório da revisão.
        test('sem `ativo`, o gateway criado não tem o campo ativo', async () => {
            const criado = await criarGateway();
            assert.equal('ativo' in criado, false);

            const ativado = await pedir(servidor, 'PATCH', `/v1/gateways/${criado.id}/ativar`);
            assert.equal(ativado.json.ativo, true);
        });

        test('com `ativo: false`, guarda false', async () => {
            const criado = await criarGateway({ ativo: false });
            assert.equal(criado.ativo, false);
        });

        test('devolve `backends` montado a partir de backendIds', async () => {
            const criado = await criarGateway({ backendIds: [1, 2] });
            assert.deepEqual(criado.backendIds, [1, 2]);
            assert.deepEqual(criado.backends.map(({ id }) => id), [1, 2]);
        });
    });

    describe('POST de backend com corpo que não é objeto', () => {
        const casos = [
            ['array', '[1, 2]'],
            ['texto', '"abc"'],
            ['número', '42'],
            ['null', 'null'],
        ];
        for (const [nome, corpo] of casos) {
            test(nome, async () => {
                const resposta = await pedir(servidor, 'POST', '/v1/backends', corpo);
                assert.equal(resposta.status, 400);
                // Agora o POST de backend valida como o de gateway: o erro vem em `errors`.
                assert.equal(resposta.json.message, 'Dados inválidos');
                assert.deepEqual(resposta.json.errors, [{ campo: 'corpo', mensagem: 'Envie um objeto JSON' }]);
            });
        }

        test('corpo vazio', async () => {
            const resposta = await pedir(servidor, 'POST', '/v1/backends');
            assert.equal(resposta.status, 400);
        });
    });

    describe('paginação de backends', () => {
        test('sem parâmetros: página 0 com size 10', async () => {
            const { status, json } = await get('/v1/backends');
            assert.equal(status, 200);
            assert.equal(json.number, 0);
            assert.equal(json.size, 10);
            assert.equal(json.totalElements, backendsDoArquivo.length);
            assert.equal(json.first, true);
            assert.equal(json.last, true);
        });

        test('page além da última devolve página vazia, não erro', async () => {
            const { status, json } = await get('/v1/backends?page=99&size=2');
            assert.equal(status, 200);
            assert.deepEqual(json.content, []);
            assert.equal(json.empty, true);
            assert.equal(json.numberOfElements, 0);
            assert.equal(json.number, 99);
            assert.equal(json.totalElements, backendsDoArquivo.length);
            assert.equal(json.totalPages, Math.ceil(backendsDoArquivo.length / 2));
            assert.equal(json.first, false);
            assert.equal(json.last, true);
        });

        test('divide em páginas e marca first/last', async () => {
            const primeira = (await get('/v1/backends?page=0&size=2')).json;
            assert.equal(primeira.content.length, 2);
            assert.equal(primeira.first, true);
            assert.equal(primeira.last, false);

            const segunda = (await get('/v1/backends?page=1&size=2')).json;
            assert.equal(segunda.content.length, backendsDoArquivo.length - 2);
            assert.equal(segunda.first, false);
            assert.equal(segunda.last, true);
        });

        test('size=0 é recusado', async () => {
            assert.equal((await get('/v1/backends?size=0')).status, 400);
        });

        test('page=abc é recusado', async () => {
            assert.equal((await get('/v1/backends?page=abc')).status, 400);
        });

        test('page negativo e size não inteiro são recusados', async () => {
            assert.equal((await get('/v1/backends?page=-1')).status, 400);
            assert.equal((await get('/v1/backends?size=1.5')).status, 400);
        });
    });

    describe('filtros de backends', () => {
        const ids = (resposta) => resposta.json.content.map(({ id }) => id);

        test('ambiente', async () => {
            const ambiente = backendsDoArquivo[0].ambiente;
            const esperado = backendsDoArquivo.filter((b) => b.ambiente === ambiente).map(({ id }) => id);
            assert.ok(esperado.length < backendsDoArquivo.length, 'o filtro precisa excluir alguém para valer');

            const resposta = await get(`/v1/backends?ambiente=${ambiente}`);
            assert.deepEqual(ids(resposta), esperado);
            assert.equal(resposta.json.totalElements, esperado.length);
        });

        test('status', async () => {
            const status = backendsDoArquivo.at(-1).status;
            const esperado = backendsDoArquivo.filter((b) => b.status === status).map(({ id }) => id);
            assert.ok(esperado.length < backendsDoArquivo.length, 'o filtro precisa excluir alguém para valer');

            const resposta = await get(`/v1/backends?status=${status}`);
            assert.deepEqual(ids(resposta), esperado);
        });

        test('ambiente e status juntos (sem resultado) devolvem lista vazia', async () => {
            const resposta = await get('/v1/backends?ambiente=PRD&status=DOWN');
            assert.equal(resposta.status, 200);
            assert.deepEqual(resposta.json.content, []);
            assert.equal(resposta.json.totalElements, 0);
            assert.equal(resposta.json.totalPages, 0);
            assert.equal(resposta.json.empty, true);
        });

        test('valor que não existe devolve lista vazia', async () => {
            const resposta = await get('/v1/backends?ambiente=NAO-EXISTE');
            assert.equal(resposta.status, 200);
            assert.equal(resposta.json.totalElements, 0);
        });
    });

    describe('CORS', () => {
        test('OPTIONS responde 204 sem corpo e com os cabeçalhos de CORS', async () => {
            const resposta = await pedir(servidor, 'OPTIONS', '/v1/gateways');
            assert.equal(resposta.status, 204);
            assert.equal(resposta.texto, '');
            assert.equal(resposta.headers.get('access-control-allow-origin'), '*');
            assert.equal(
                resposta.headers.get('access-control-allow-methods'),
                'GET, POST, PUT, PATCH, DELETE, OPTIONS',
            );
            assert.equal(resposta.headers.get('access-control-allow-headers'), 'Authorization, Content-Type');
        });

        test('as respostas normais e as de erro também levam o cabeçalho de CORS', async () => {
            const ok = await get('/health');
            const erro = await get('/v1/gateways/9999');
            assert.equal(ok.headers.get('access-control-allow-origin'), '*');
            assert.equal(erro.headers.get('access-control-allow-origin'), '*');
        });
    });
});

// Corpo mínimo válido de um POST de backend (os 15 campos obrigatórios do BackendCreateDTO).
const backendMinimo = {
    nome: 'Backend de teste',
    descricao: 'Backend criado pelo teste',
    versao: '1.0.0',
    gitlabId: 900,
    status: 'UP',
    ambiente: 'DEV',
    responsavel: 'equipe.teste',
    baseUrl: 'https://teste.local',
    urlRepo: '',
    urlDocumentacao: '',
    urlLogs: '',
    urlHealthCheck: 'https://teste.local/health',
    apiNumero: 'API-900',
    stack: ['Java'],
    techTags: ['teste'],
};

// Campos de cada DTO do swagger de resposta. Conferir as chaves exatas pega nome trocado ou campo esquecido.
const CAMPOS_PIPELINE = ['createdAt', 'id', 'iid', 'name', 'projectId', 'ref', 'sha', 'source', 'status', 'updatedAt', 'webUrl'];
const CAMPOS_SAUDE_BACKEND = ['dataUltimaVerificacao', 'detalhesErro', 'id', 'nome', 'ultimoStatus', 'urlHealthCheck'];
const comOrdem = (objeto) => Object.keys(objeto).sort();

describe('rotas de leitura (dados iniciais, nada é alterado)', () => {
    let servidor;

    before(async () => {
        servidor = await iniciarServidor(PASTA);
    });
    after(() => derrubar(servidor));

    const get = (caminho) => pedir(servidor, 'GET', caminho);

    describe('GET /v1/gateways/{id}/versao', () => {
        test('devolve GatewayVersionDTO com a versão do arquivo versoes-gitlab.json', async () => {
            const { status, json } = await get('/v1/gateways/1/versao');
            assert.equal(status, 200);
            assert.deepEqual(json, { gatewayId: 1, nomeGateway: 'Gateway Pagamentos', versaoGitlab: '1.4.2' });
        });

        test('gitlabId que não está no arquivo vira 0.0.0', async () => {
            assert.equal((await get('/v1/gateways/2/versao')).json.versaoGitlab, '0.0.0');
            assert.equal((await get('/v1/gateways/3/versao')).json.versaoGitlab, '0.0.0');
        });
    });

    describe('GET /v1/gateways/{id}/status', () => {
        test('gateway com todos os backends UP é UP', async () => {
            const { status, json } = await get('/v1/gateways/1/status');
            assert.equal(status, 200);
            assert.deepEqual(comOrdem(json), [
                'ativo', 'backends', 'gatewayId', 'nomeGateway', 'statusAgregado',
                'totalBackends', 'totalDown', 'totalUnknown', 'totalUp',
            ]);
            assert.equal(json.gatewayId, 1);
            assert.equal(json.nomeGateway, 'Gateway Pagamentos');
            assert.equal(json.ativo, true);
            assert.equal(json.statusAgregado, 'UP');
            assert.equal(json.totalBackends, 2);
            assert.equal(json.totalUp, 2);
            assert.equal(json.totalDown, 0);
            assert.equal(json.totalUnknown, 0);
        });

        test('cada backend traz backendId, nome, ultimoStatus e dataUltimaVerificacao', async () => {
            const { json } = await get('/v1/gateways/1/status');
            assert.deepEqual(json.backends.map(comOrdem), [
                ['backendId', 'dataUltimaVerificacao', 'nome', 'ultimoStatus'],
                ['backendId', 'dataUltimaVerificacao', 'nome', 'ultimoStatus'],
            ]);
            assert.deepEqual(json.backends[0], {
                backendId: 1,
                nome: 'Backend Pagamentos',
                ultimoStatus: 'UP',
                dataUltimaVerificacao: backendsDoArquivo[0].dataUltimaVerificacao,
            });
            assert.deepEqual(json.backends.map(({ backendId }) => backendId), [1, 2]);
        });

        test('gateway com o único backend DOWN é DOWN', async () => {
            const { json } = await get('/v1/gateways/2/status');
            assert.equal(json.statusAgregado, 'DOWN');
            assert.equal(json.totalDown, 1);
            assert.equal(json.totalUp, 0);
        });

        test('gateway sem backends é UNKNOWN e, mesmo inativo, só o `ativo` muda', async () => {
            const { json } = await get('/v1/gateways/3/status');
            assert.equal(json.statusAgregado, 'UNKNOWN');
            assert.equal(json.ativo, false);
            assert.equal(json.totalBackends, 0);
            assert.deepEqual(json.backends, []);
        });
    });

    describe('GET /v1/gateways/{id}/pipelines', () => {
        test('só os pipelines do projeto do gateway, do id maior para o menor', async () => {
            const { status, json } = await get('/v1/gateways/1/pipelines');
            assert.equal(status, 200);
            assert.deepEqual(json.map(({ id, status: situacao }) => [id, situacao]), [[2, 'running'], [1, 'success']]);
            assert.ok(json.every(({ projectId }) => projectId === 101));
            assert.deepEqual(comOrdem(json[0]), CAMPOS_PIPELINE);
        });

        test('cada gateway enxerga só o seu projeto', async () => {
            assert.deepEqual((await get('/v1/gateways/2/pipelines')).json.map(({ id }) => id), [3]);
        });

        test('gateway sem pipeline devolve lista vazia, não 404', async () => {
            const { status, json } = await get('/v1/gateways/3/pipelines');
            assert.equal(status, 200);
            assert.deepEqual(json, []);
        });
    });

    describe('GET /v1/gateways/{id}/pipeline/status (erros)', () => {
        for (const valor of ['abc', '', '-1', '1.5', '1e1', '0x10']) {
            test(`pipelineId=${JSON.stringify(valor)} é 400`, async () => {
                const { status, json } = await get(`/v1/gateways/1/pipeline/status?pipelineId=${valor}`);
                assert.equal(status, 400);
                assert.equal(json.message, 'pipelineId deve ser um número inteiro');
            });
        }

        test('gateway sem pipelines e sem pipelineId é 404', async () => {
            const { status, json } = await get('/v1/gateways/3/pipeline/status');
            assert.equal(status, 404);
            assert.equal(json.message, 'Pipeline não encontrado');
        });

        test('pipelineId que não existe é 404', async () => {
            assert.equal((await get('/v1/gateways/1/pipeline/status?pipelineId=999')).status, 404);
        });

        test('pipelineId de outro projeto é 404', async () => {
            // O pipeline 3 existe, mas é do gateway 2 (projeto 102).
            assert.equal((await get('/v1/gateways/1/pipeline/status?pipelineId=3')).status, 404);
        });
    });

    describe('GET /v1/gateways/{id}/endpoints/contagem', () => {
        test('totalBackends conta os backends vinculados', async () => {
            const { status, json } = await get('/v1/gateways/1/endpoints/contagem');
            assert.equal(status, 200);
            assert.deepEqual(json, {
                gatewayId: 1,
                nomeGateway: 'Gateway Pagamentos',
                totalBackends: 2,
                fonte: 'backends vinculados (simulado)',
            });
        });

        test('gateway sem backends tem total 0', async () => {
            assert.equal((await get('/v1/gateways/3/endpoints/contagem')).json.totalBackends, 0);
        });
    });

    describe('backends: leituras', () => {
        test('GET /{id}/status devolve BackendHealthStatusDTO só com leitura', async () => {
            const { status, json } = await get('/v1/backends/3/status');
            assert.equal(status, 200);
            assert.deepEqual(comOrdem(json), CAMPOS_SAUDE_BACKEND);
            assert.deepEqual(json, {
                id: 3,
                nome: 'Backend Clientes',
                urlHealthCheck: 'https://clientes-api.empresa.com/health',
                ultimoStatus: 'DOWN',
                dataUltimaVerificacao: '2026-10-17T09:30:00Z',
                detalhesErro: 'Servidor fora do ar',
            });
            assert.deepEqual((await get('/v1/backends/3/status')).json, json);
        });

        test('GET /{id}/versao devolve a versão do GitLab, não a da entidade', async () => {
            const resposta = await fetch(`${servidor.url}/v1/backends/3/versao`);
            assert.equal(resposta.status, 200);
            assert.match(resposta.headers.get('content-type'), /^text\/plain/);
            assert.equal(await resposta.text(), '3.0.1'); // a entidade tem 3.0.0
        });

        test('a resposta text/plain também leva o cabeçalho de CORS', async () => {
            const resposta = await fetch(`${servidor.url}/v1/backends/1/versao`);
            assert.equal(resposta.headers.get('access-control-allow-origin'), '*');
            assert.equal(await resposta.text(), '1.0.0');
        });

        test('GET /{id}/versao/validar: versões iguais concordam', async () => {
            const { status, json } = await get('/v1/backends/1/versao/validar');
            assert.equal(status, 200);
            assert.deepEqual(json, {
                backendId: 1,
                nomeBackend: 'Backend Pagamentos',
                versaoEntidade: '1.0.0',
                versaoGitlab: '1.0.0',
                versoesConcordam: true,
            });
        });

        test('GET /{id}/versao/validar: o backend 3 discorda (3.0.0 na entidade, 3.0.1 no GitLab)', async () => {
            const { json } = await get('/v1/backends/3/versao/validar');
            assert.equal(json.versaoEntidade, '3.0.0');
            assert.equal(json.versaoGitlab, '3.0.1');
            assert.equal(json.versoesConcordam, false);
        });

        test('GET /{id}/db/status copia o status do backend e monta a URL de /health/db', async () => {
            const { status, json } = await get('/v1/backends/3/db/status');
            assert.equal(status, 200);
            assert.deepEqual(comOrdem(json), ['backendId', 'dataConsulta', 'detalhes', 'nomeBackend', 'status', 'urlConsultada']);
            assert.equal(json.backendId, 3);
            assert.equal(json.nomeBackend, 'Backend Clientes');
            assert.equal(json.urlConsultada, 'https://clientes-api.empresa.com/health/db');
            assert.equal(json.status, 'DOWN');
            assert.equal(json.detalhes, 'Banco de dados fora do ar (simulado)');
            assert.equal(json.dataConsulta.length, 20);
        });

        test('GET /{id}/db/status de um backend UP tem outro texto', async () => {
            const { json } = await get('/v1/backends/1/db/status');
            assert.equal(json.status, 'UP');
            assert.equal(json.detalhes, 'Banco de dados respondendo (simulado)');
        });

        test('GET /{id}/apis/contagem: totalEndpoints = 2 + 3*id e totalOperacoes = o dobro', async () => {
            const { status, json } = await get('/v1/backends/2/apis/contagem');
            assert.equal(status, 200);
            assert.deepEqual(json, {
                backendId: 2,
                nomeBackend: 'Backend Cadastro',
                urlConsultada: 'https://cad-api.empresa.com/v3/api-docs',
                totalEndpoints: 8,
                totalOperacoes: 16,
                fonte: 'OpenAPI (simulado)',
            });
        });

        test('GET /{id}/statuspipe sem pipeline é 404 (o backend 2 não tem nenhum)', async () => {
            const { status, json } = await get('/v1/backends/2/statuspipe');
            assert.equal(status, 404);
            assert.equal(json.message, 'Pipeline não encontrado');
        });
    });

    describe('auditoria de entidade que existe mas nunca mudou', () => {
        test('gateway: 200 com lista vazia', async () => {
            const { status, json } = await get('/v1/auditoria/gateways/3');
            assert.equal(status, 200);
            assert.deepEqual(json, []);
        });

        test('backend: 200 com lista vazia', async () => {
            const { status, json } = await get('/v1/auditoria/backends/1');
            assert.equal(status, 200);
            assert.deepEqual(json, []);
        });
    });

    describe('404', () => {
        // Id que não existe e id que não é número, em todas as rotas novas de leitura.
        const rotasDeGateway = ['versao', 'status', 'pipelines', 'pipeline/status', 'endpoints/contagem'];
        const rotasDeBackend = ['status', 'statuspipe', 'versao', 'versao/validar', 'db/status', 'apis/contagem'];
        for (const id of ['9999', 'abc']) {
            for (const rota of rotasDeGateway) {
                test(`GET /v1/gateways/${id}/${rota}`, async () => {
                    const resposta = await get(`/v1/gateways/${id}/${rota}`);
                    assert.equal(resposta.status, 404);
                    assert.equal(resposta.json.message, 'Gateway não encontrado');
                });
            }
            for (const rota of rotasDeBackend) {
                test(`GET /v1/backends/${id}/${rota}`, async () => {
                    const resposta = await get(`/v1/backends/${id}/${rota}`);
                    assert.equal(resposta.status, 404);
                    assert.equal(resposta.json.message, 'Backend não encontrado');
                });
            }
            for (const rota of ['verificar', 'runpipe']) {
                test(`POST /v1/backends/${id}/${rota}`, async () => {
                    const resposta = await pedir(servidor, 'POST', `/v1/backends/${id}/${rota}`);
                    assert.equal(resposta.status, 404);
                    assert.equal(resposta.json.message, 'Backend não encontrado');
                });
            }
            test(`PUT e DELETE /v1/backends/${id}`, async () => {
                const put = await pedir(servidor, 'PUT', `/v1/backends/${id}`, JSON.stringify({ nome: 'x' }));
                const apagar = await pedir(servidor, 'DELETE', `/v1/backends/${id}`);
                assert.equal(put.status, 404);
                assert.equal(apagar.status, 404);
                assert.equal(apagar.json.message, 'Backend não encontrado');
            });
            test(`GET /v1/auditoria/gateways/${id} e /backends/${id} sem histórico`, async () => {
                const gateway = await get(`/v1/auditoria/gateways/${id}`);
                const backend = await get(`/v1/auditoria/backends/${id}`);
                assert.equal(gateway.status, 404);
                assert.equal(gateway.json.message, 'Gateway não encontrado');
                assert.equal(backend.status, 404);
                assert.equal(backend.json.message, 'Backend não encontrado');
            });
        }

        test('caminhos que o mock não tem: subcaminho solto, método trocado e rotas no singular', async () => {
            assert.equal((await get('/v1/backends/1/naoexiste')).json.message, 'Rota não encontrada');
            assert.equal((await get('/v1/backends/1/verificar')).status, 404); // verificar é POST
            assert.equal((await pedir(servidor, 'POST', '/v1/backends/1/status')).status, 404); // status é GET
            assert.equal((await get('/v1/gateways/1/pipeline')).status, 404);
            assert.equal((await get('/v1/backend/1')).status, 404); // o singular do swagger não entra (PD-03)
            assert.equal((await get('/v1/auditoria/backend/1')).status, 404);
            assert.equal((await get('/v1/auditoria/gateways')).status, 404);
        });
    });

    describe('timestamps com 20 caracteres', () => {
        test('/health e o corpo de erro', async () => {
            assert.equal((await get('/health')).json.timestamp.length, 20);
            assert.equal((await get('/v1/gateways/9999')).json.timestamp.length, 20);
        });
    });

    describe('CORS nas rotas novas', () => {
        test('OPTIONS com Access-Control-Request-Method DELETE (e PUT) cobre o método e o Content-Type', async () => {
            for (const metodo of ['DELETE', 'PUT']) {
                const resposta = await fetch(`${servidor.url}/v1/backends/1`, {
                    method: 'OPTIONS',
                    headers: {
                        Origin: 'http://localhost:4200',
                        'Access-Control-Request-Method': metodo,
                        'Access-Control-Request-Headers': 'content-type',
                    },
                });
                assert.equal(resposta.status, 204);
                const metodosPermitidos = resposta.headers.get('access-control-allow-methods').split(', ');
                assert.ok(metodosPermitidos.includes(metodo), metodo);
                assert.match(resposta.headers.get('access-control-allow-headers'), /Content-Type/);
            }
        });
    });
});

describe('rotas que alteram dados', () => {
    let servidor;
    let gitlabIdSeguinte = 900;

    before(async () => {
        servidor = await iniciarServidor(PASTA);
    });
    after(() => derrubar(servidor));

    const get = (caminho) => pedir(servidor, 'GET', caminho);
    const post = (caminho) => pedir(servidor, 'POST', caminho);
    const enviar = (metodo, caminho, objeto) => pedir(servidor, metodo, caminho, JSON.stringify(objeto));

    // Cada teste cria os próprios backends (com gitlabId só dele) para não depender dos outros.
    async function criarBackend(extra = {}) {
        const resposta = await enviar('POST', '/v1/backends', { ...backendMinimo, gitlabId: gitlabIdSeguinte++, ...extra });
        assert.equal(resposta.status, 200, resposta.texto);
        return resposta.json;
    }
    async function criarGateway(extra = {}) {
        const resposta = await enviar('POST', '/v1/gateways', { nome: 'Gateway de teste', contextPath: '/t', backendIds: [], ...extra });
        assert.equal(resposta.status, 200, resposta.texto);
        return resposta.json;
    }
    const acoesDe = (resposta) => resposta.json.map(({ acao }) => acao);

    describe('POST /v1/backends (agora valida)', () => {
        test('válido: 200, id sequencial e valores padrão dos campos que não vieram', async () => {
            const primeiro = await criarBackend();
            const segundo = await criarBackend();
            assert.equal(segundo.id, primeiro.id + 1);
            assert.equal(primeiro.ultimoStatus, 'UNKNOWN');
            assert.equal(primeiro.detalhesErro, '');
            assert.equal(primeiro.nome, 'Backend de teste');
            assert.deepEqual((await get(`/v1/backends/${primeiro.id}`)).json, primeiro);
        });

        test('dataUltimaVerificacao do backend criado tem 20 caracteres (maxLength do BackendUpdateDTO)', async () => {
            const criado = await criarBackend();
            assert.equal(criado.dataUltimaVerificacao.length, 20);
            assert.match(criado.dataUltimaVerificacao, /Z$/);
        });

        test('o que veio no corpo vence o valor padrão; id e gatewayId do corpo são ignorados', async () => {
            const criado = await criarBackend({ ultimoStatus: 'DOWN', detalhesErro: 'caiu', id: 5, gatewayId: 3 });
            assert.equal(criado.ultimoStatus, 'DOWN');
            assert.equal(criado.detalhesErro, 'caiu');
            assert.notEqual(criado.id, 5);
            assert.equal('gatewayId' in criado, false);
        });

        test('corpo vazio gera um erro para cada um dos 15 campos obrigatórios', async () => {
            const resposta = await enviar('POST', '/v1/backends', {});
            assert.equal(resposta.status, 400);
            assert.equal(resposta.json.message, 'Dados inválidos');
            assert.equal(resposta.json.errors.length, 15);
            assert.ok(resposta.json.errors.every(({ mensagem }) => mensagem === 'Campo obrigatório'));
        });

        test('campo inválido devolve campo e mensagem, e nada é criado', async () => {
            const antes = (await get('/v1/backends')).json.totalElements;
            const resposta = await enviar('POST', '/v1/backends', { ...backendMinimo, status: 'X', ambiente: 'PROD' });
            assert.equal(resposta.status, 400);
            assert.deepEqual(resposta.json.errors, [
                { campo: 'status', mensagem: 'Deve ser um destes valores: UP, DOWN, DEGRADED, UNKNOWN' },
                { campo: 'ambiente', mensagem: 'Deve ser um destes valores: DEV, HML, PRD' },
            ]);
            assert.equal((await get('/v1/backends')).json.totalElements, antes);
        });
    });

    describe('PUT /v1/backends/{id}', () => {
        test('merge raso: troca só o que veio, mantém o resto e o id', async () => {
            const criado = await criarBackend();
            const resposta = await enviar('PUT', `/v1/backends/${criado.id}`, { nome: 'Outro nome', id: 12345 });
            assert.equal(resposta.status, 200);
            assert.deepEqual(resposta.json, { ...criado, nome: 'Outro nome' });
            assert.deepEqual((await get(`/v1/backends/${criado.id}`)).json, resposta.json);
        });

        test('corpo inválido: 400 e o backend não muda', async () => {
            const criado = await criarBackend();
            const resposta = await enviar('PUT', `/v1/backends/${criado.id}`, { nome: 'a'.repeat(101) });
            assert.equal(resposta.status, 400);
            assert.deepEqual(resposta.json.errors, [{ campo: 'nome', mensagem: 'Deve ter no máximo 100 caracteres' }]);
            assert.deepEqual((await get(`/v1/backends/${criado.id}`)).json, criado);
        });

        test('no PUT os campos obrigatórios do POST não são exigidos', async () => {
            const criado = await criarBackend();
            assert.equal((await enviar('PUT', `/v1/backends/${criado.id}`, {})).status, 200);
        });

        test('JSON quebrado: 400', async () => {
            const criado = await criarBackend();
            const resposta = await pedir(servidor, 'PUT', `/v1/backends/${criado.id}`, '{quebrado');
            assert.equal(resposta.status, 400);
            assert.equal(resposta.json.message, 'JSON inválido');
        });
    });

    describe('DELETE /v1/backends/{id}', () => {
        test('200 com corpo vazio e o backend some', async () => {
            const criado = await criarBackend();
            const resposta = await pedir(servidor, 'DELETE', `/v1/backends/${criado.id}`);
            assert.equal(resposta.status, 200);
            assert.equal(resposta.texto, '');
            assert.equal((await get(`/v1/backends/${criado.id}`)).status, 404);
        });

        test('remove o id de backendIds dos gateways que o vinculavam', async () => {
            const backend = await criarBackend();
            const outro = await criarBackend();
            const gateway = await criarGateway({ backendIds: [1, backend.id, outro.id] });

            await pedir(servidor, 'DELETE', `/v1/backends/${backend.id}`);

            const depois = (await get(`/v1/gateways/${gateway.id}`)).json;
            assert.deepEqual(depois.backendIds, [1, outro.id]);
            assert.deepEqual(depois.backends.map(({ id }) => id), [1, outro.id]);
            const contagem = (await get(`/v1/gateways/${gateway.id}/endpoints/contagem`)).json;
            assert.equal(contagem.totalBackends, 2);
        });

        test('gateway que não vinculava o backend fica como estava', async () => {
            const backend = await criarBackend();
            const antes = (await get('/v1/gateways/2')).json;
            await pedir(servidor, 'DELETE', `/v1/backends/${backend.id}`);
            assert.deepEqual((await get('/v1/gateways/2')).json, antes);
            assert.equal(acoesDe(await get('/v1/auditoria/gateways/2')).includes('ATUALIZAR'), false);
        });

        test('a exclusão aparece na auditoria do gateway que perdeu o vínculo', async () => {
            const backend = await criarBackend();
            const gateway = await criarGateway({ backendIds: [backend.id] });
            await pedir(servidor, 'DELETE', `/v1/backends/${backend.id}`);

            const historico = (await get(`/v1/auditoria/gateways/${gateway.id}`)).json;
            assert.deepEqual(historico.map(({ acao }) => acao), ['ATUALIZAR', 'CRIAR']);
            assert.equal(historico[0].detalhes, `Backend ${backend.id} removido de backendIds (backend excluído)`);
        });
    });

    describe('POST /v1/backends/{id}/verificar', () => {
        test('UNKNOWN com URL de health http(s) vira UP e grava status, ultimoStatus e data', async () => {
            const criado = await criarBackend({ status: 'UNKNOWN' });
            await enviar('PUT', `/v1/backends/${criado.id}`, { dataUltimaVerificacao: '2020-01-01T00:00:00Z' });

            const resposta = await post(`/v1/backends/${criado.id}/verificar`);
            assert.equal(resposta.status, 200);
            assert.deepEqual(comOrdem(resposta.json), CAMPOS_SAUDE_BACKEND);
            assert.equal(resposta.json.id, criado.id);
            assert.equal(resposta.json.nome, criado.nome);
            assert.equal(resposta.json.urlHealthCheck, criado.urlHealthCheck);
            assert.equal(resposta.json.ultimoStatus, 'UP');
            assert.equal(resposta.json.detalhesErro, '');
            assert.equal(resposta.json.dataUltimaVerificacao.length, 20);
            assert.notEqual(resposta.json.dataUltimaVerificacao, '2020-01-01T00:00:00Z');

            const guardado = (await get(`/v1/backends/${criado.id}`)).json;
            assert.equal(guardado.status, 'UP');
            assert.equal(guardado.ultimoStatus, 'UP');
            assert.equal(guardado.dataUltimaVerificacao, resposta.json.dataUltimaVerificacao);
        });

        test('UNKNOWN com URL de health sem http(s) vira DOWN, com o detalhe do erro', async () => {
            const criado = await criarBackend({ status: 'UNKNOWN', urlHealthCheck: 'sem-protocolo' });
            const resposta = await post(`/v1/backends/${criado.id}/verificar`);
            assert.equal(resposta.json.ultimoStatus, 'DOWN');
            assert.equal(resposta.json.detalhesErro, 'Falha simulada: servidor fora do ar');
            const guardado = (await get(`/v1/backends/${criado.id}`)).json;
            assert.equal(guardado.status, 'DOWN');
            assert.equal(guardado.detalhesErro, 'Falha simulada: servidor fora do ar');
        });

        test('DOWN continua DOWN e DEGRADED continua DEGRADED, mesmo com URL válida', async () => {
            const caido = await criarBackend({ status: 'DOWN' });
            const lento = await criarBackend({ status: 'DEGRADED' });
            assert.equal((await post(`/v1/backends/${caido.id}/verificar`)).json.ultimoStatus, 'DOWN');
            const resposta = await post(`/v1/backends/${lento.id}/verificar`);
            assert.equal(resposta.json.ultimoStatus, 'DEGRADED');
            assert.equal(resposta.json.detalhesErro, 'Resposta lenta simulada');
        });

        test('UP continua UP e limpa o detalhesErro', async () => {
            const criado = await criarBackend({ status: 'UP', detalhesErro: 'erro antigo' });
            const resposta = await post(`/v1/backends/${criado.id}/verificar`);
            assert.equal(resposta.json.ultimoStatus, 'UP');
            assert.equal(resposta.json.detalhesErro, '');
        });

        test('o status do gateway passa a refletir a verificação', async () => {
            const backend = await criarBackend({ status: 'UNKNOWN' });
            const gateway = await criarGateway({ backendIds: [backend.id] });
            assert.equal((await get(`/v1/gateways/${gateway.id}/status`)).json.statusAgregado, 'UNKNOWN');

            await post(`/v1/backends/${backend.id}/verificar`);

            const depois = (await get(`/v1/gateways/${gateway.id}/status`)).json;
            assert.equal(depois.statusAgregado, 'UP');
            assert.equal(depois.totalUp, 1);
            assert.equal(depois.totalUnknown, 0);
        });
    });

    describe('GET /v1/gateways/{id}/status (agregado)', () => {
        // Cada linha: statuses (ultimoStatus) dos backends do gateway => agregado esperado.
        const casos = [
            [['UP', 'UP'], 'UP'],
            [['DOWN', 'DOWN'], 'DOWN'],
            [['UNKNOWN', 'UNKNOWN'], 'UNKNOWN'],
            [['UP', 'DOWN'], 'DEGRADED'],
            [['UP', 'UNKNOWN'], 'DEGRADED'],
            [['DOWN', 'UNKNOWN'], 'DEGRADED'],
            [['DEGRADED', 'DEGRADED'], 'DEGRADED'],
        ];
        for (const [statuses, esperado] of casos) {
            test(`${statuses.join(' + ')} => ${esperado}`, async () => {
                const backendIds = [];
                for (const ultimoStatus of statuses) backendIds.push((await criarBackend({ ultimoStatus })).id);
                const gateway = await criarGateway({ backendIds });
                const { json } = await get(`/v1/gateways/${gateway.id}/status`);
                assert.equal(json.statusAgregado, esperado);
                assert.equal(json.totalBackends, statuses.length);
                assert.equal(json.totalUp, statuses.filter((s) => s === 'UP').length);
                assert.equal(json.totalDown, statuses.filter((s) => s === 'DOWN').length);
                assert.equal(json.totalUnknown, statuses.filter((s) => s === 'UNKNOWN').length);
            });
        }

        test('DEGRADED não tem contador: a soma dos totais fica menor que totalBackends', async () => {
            const backend = await criarBackend({ ultimoStatus: 'DEGRADED' });
            const gateway = await criarGateway({ backendIds: [backend.id] });
            const { json } = await get(`/v1/gateways/${gateway.id}/status`);
            assert.equal(json.totalBackends, 1);
            assert.equal(json.totalUp + json.totalDown + json.totalUnknown, 0);
        });

        test('`ativo` não altera o agregado', async () => {
            const backend = await criarBackend({ ultimoStatus: 'UP' });
            const gateway = await criarGateway({ backendIds: [backend.id], ativo: false });
            const { json } = await get(`/v1/gateways/${gateway.id}/status`);
            assert.equal(json.ativo, false);
            assert.equal(json.statusAgregado, 'UP');
        });
    });

    describe('runpipe e statuspipe', () => {
        test('runpipe sem ref cria um pipeline created na ref main, do projeto do backend', async () => {
            const backend = await criarBackend();
            const resposta = await post(`/v1/backends/${backend.id}/runpipe`);
            assert.equal(resposta.status, 200);
            assert.deepEqual(comOrdem(resposta.json), CAMPOS_PIPELINE);
            assert.equal(resposta.json.status, 'created');
            assert.equal(resposta.json.ref, 'main');
            assert.equal(resposta.json.projectId, backend.gitlabId);
            assert.equal(resposta.json.iid, 1);
            assert.equal(resposta.json.source, 'api');
            assert.equal(resposta.json.name, `Deploy ${backend.nome}`);
            assert.equal(resposta.json.sha.length, 40);
            assert.equal(resposta.json.createdAt.length, 20);
            assert.equal(resposta.json.updatedAt.length, 20);
            assert.equal(resposta.json.webUrl, `https://gitlab.exemplo.local/projeto/${backend.gitlabId}/-/pipelines/${resposta.json.id}`);
        });

        test('runpipe?ref=dev usa a ref recebida', async () => {
            const backend = await criarBackend();
            assert.equal((await post(`/v1/backends/${backend.id}/runpipe?ref=dev`)).json.ref, 'dev');
        });

        test('runpipe?ref= vazio é 400 e não cria pipeline', async () => {
            const backend = await criarBackend();
            const resposta = await post(`/v1/backends/${backend.id}/runpipe?ref=`);
            assert.equal(resposta.status, 400);
            assert.equal(resposta.json.message, 'ref não pode ser vazio');
            assert.equal((await get(`/v1/backends/${backend.id}/statuspipe`)).status, 404);
        });

        test('ids de pipeline são sequenciais e o iid conta por projeto', async () => {
            const a = await criarBackend();
            const b = await criarBackend();
            const primeiro = (await post(`/v1/backends/${a.id}/runpipe`)).json;
            const outroProjeto = (await post(`/v1/backends/${b.id}/runpipe`)).json;
            const segundo = (await post(`/v1/backends/${a.id}/runpipe`)).json;
            assert.equal(outroProjeto.id, primeiro.id + 1);
            assert.equal(segundo.id, primeiro.id + 2);
            assert.deepEqual([primeiro.iid, outroProjeto.iid, segundo.iid], [1, 1, 2]);
        });

        test('runpipe + 3 consultas de statuspipe dão created, running, success', async () => {
            const backend = await criarBackend();
            const criado = (await post(`/v1/backends/${backend.id}/runpipe`)).json;
            assert.equal(criado.status, 'created');

            const vistos = [];
            for (let i = 0; i < 3; i++) {
                const resposta = await get(`/v1/backends/${backend.id}/statuspipe`);
                assert.equal(resposta.status, 200);
                assert.equal(resposta.json.id, criado.id);
                vistos.push(resposta.json.status);
            }
            assert.deepEqual(vistos, ['created', 'running', 'success']);
        });

        test('success é final: consultas seguintes continuam success', async () => {
            const backend = await criarBackend();
            await post(`/v1/backends/${backend.id}/runpipe`);
            for (let i = 0; i < 3; i++) await get(`/v1/backends/${backend.id}/statuspipe`);
            const quarta = (await get(`/v1/backends/${backend.id}/statuspipe`)).json;
            const quinta = (await get(`/v1/backends/${backend.id}/statuspipe`)).json;
            assert.equal(quarta.status, 'success');
            assert.deepEqual(quinta, quarta);
        });

        test('com o backend DOWN o pipeline termina em failed', async () => {
            const backend = await criarBackend({ status: 'DOWN' });
            await post(`/v1/backends/${backend.id}/runpipe`);
            const vistos = [];
            for (let i = 0; i < 4; i++) vistos.push((await get(`/v1/backends/${backend.id}/statuspipe`)).json.status);
            assert.deepEqual(vistos, ['created', 'running', 'failed', 'failed']);
        });

        test('o backend ficar DOWN no meio do caminho vale no último passo', async () => {
            const backend = await criarBackend({ status: 'UP' });
            await post(`/v1/backends/${backend.id}/runpipe`);
            await get(`/v1/backends/${backend.id}/statuspipe`); // created
            await enviar('PUT', `/v1/backends/${backend.id}`, { status: 'DOWN' });
            assert.equal((await get(`/v1/backends/${backend.id}/statuspipe`)).json.status, 'running');
            assert.equal((await get(`/v1/backends/${backend.id}/statuspipe`)).json.status, 'failed');
        });

        test('statuspipe usa o pipeline mais recente do backend', async () => {
            const backend = await criarBackend();
            await post(`/v1/backends/${backend.id}/runpipe?ref=antigo`);
            await post(`/v1/backends/${backend.id}/runpipe?ref=novo`);
            assert.equal((await get(`/v1/backends/${backend.id}/statuspipe`)).json.ref, 'novo');
        });

        test('statuspipe de backend sem pipeline é 404', async () => {
            const backend = await criarBackend();
            assert.equal((await get(`/v1/backends/${backend.id}/statuspipe`)).status, 404);
        });
    });

    describe('pipelines de gateway (só leitura, mas a consulta avança o estado)', () => {
        test('pipelines do gateway 1: consultar sem pipelineId pega o mais recente e o faz avançar', async () => {
            const primeira = (await get('/v1/gateways/1/pipeline/status')).json;
            assert.equal(primeira.id, 2);
            assert.equal(primeira.status, 'running'); // o seed tem o pipeline 2 em running

            const segunda = (await get('/v1/gateways/1/pipeline/status')).json;
            assert.equal(segunda.id, 2);
            assert.equal(segunda.status, 'success');

            const lista = (await get('/v1/gateways/1/pipelines')).json;
            assert.deepEqual(lista.map(({ id, status }) => [id, status]), [[2, 'success'], [1, 'success']]);
        });

        test('com pipelineId devolve esse pipeline; os finais não mudam', async () => {
            const antes = (await get('/v1/gateways/2/pipelines')).json[0];
            const resposta = await get(`/v1/gateways/2/pipeline/status?pipelineId=${antes.id}`);
            assert.equal(resposta.status, 200);
            assert.deepEqual(resposta.json, antes);
            assert.deepEqual((await get('/v1/gateways/2/pipelines')).json[0], antes);
        });

        test('pipeline de gateway nunca falha, mesmo com backend DOWN no mesmo projeto', async () => {
            // Gateway e backend com o mesmo gitlabId: é a única forma de o mock criar pipeline para um gateway.
            const gitlabId = gitlabIdSeguinte++;
            const backend = await criarBackend({ gitlabId, status: 'DOWN' });
            const gateway = await criarGateway({ gitlabId });
            const criado = (await post(`/v1/backends/${backend.id}/runpipe`)).json;

            const vistos = [];
            for (let i = 0; i < 3; i++) {
                vistos.push((await get(`/v1/gateways/${gateway.id}/pipeline/status?pipelineId=${criado.id}`)).json.status);
            }
            assert.deepEqual(vistos, ['created', 'running', 'success']);
        });
    });

    describe('auditoria', () => {
        test('gateway: todo o ciclo de vida, mais recente primeiro, e o histórico sobrevive à exclusão', async () => {
            const gateway = await criarGateway({ nome: 'Auditado' });
            await enviar('PUT', `/v1/gateways/${gateway.id}`, { rateLimit: 50, nome: 'Auditado 2' });
            await pedir(servidor, 'PATCH', `/v1/gateways/${gateway.id}/desativar`);
            await pedir(servidor, 'PATCH', `/v1/gateways/${gateway.id}/ativar`);
            await pedir(servidor, 'DELETE', `/v1/gateways/${gateway.id}`);
            assert.equal((await get(`/v1/gateways/${gateway.id}`)).status, 404);

            const resposta = await get(`/v1/auditoria/gateways/${gateway.id}`);
            assert.equal(resposta.status, 200);
            assert.deepEqual(acoesDe(resposta), ['EXCLUIR', 'ATIVAR', 'DESATIVAR', 'ATUALIZAR', 'CRIAR']);

            const historico = resposta.json;
            assert.deepEqual(comOrdem(historico[0]), ['acao', 'dataHora', 'detalhes', 'entidade', 'entidadeId', 'id', 'usuario']);
            assert.ok(historico.every(({ entidade, entidadeId, usuario }) =>
                entidade === 'GATEWAY' && entidadeId === gateway.id && usuario === 'poc-mock'));
            assert.ok(historico.every(({ dataHora }) => dataHora.length === 20));
            assert.deepEqual(historico.map(({ id }) => id), [...historico.map(({ id }) => id)].sort((a, b) => b - a));
            assert.equal(historico[4].detalhes, 'Gateway criado: Auditado');
            assert.equal(historico[3].detalhes, 'Campos: nome, rateLimit'); // na ordem do swagger, não do corpo
            assert.equal(historico[0].detalhes, 'Gateway excluído: Auditado 2');
        });

        test('backend: todo o ciclo de vida, incluindo VERIFICAR e EXECUTAR_PIPELINE', async () => {
            const backend = await criarBackend({ nome: 'Auditado' });
            await enviar('PUT', `/v1/backends/${backend.id}`, { descricao: 'nova' });
            await post(`/v1/backends/${backend.id}/verificar`);
            await post(`/v1/backends/${backend.id}/runpipe?ref=dev`);
            await pedir(servidor, 'DELETE', `/v1/backends/${backend.id}`);

            const resposta = await get(`/v1/auditoria/backends/${backend.id}`);
            assert.equal(resposta.status, 200);
            assert.deepEqual(acoesDe(resposta), ['EXCLUIR', 'EXECUTAR_PIPELINE', 'VERIFICAR', 'ATUALIZAR', 'CRIAR']);
            assert.ok(resposta.json.every(({ entidade, entidadeId, usuario }) =>
                entidade === 'BACKEND' && entidadeId === backend.id && usuario === 'poc-mock'));
            assert.equal(resposta.json[3].detalhes, 'Campos: descricao');
            assert.equal(resposta.json[2].detalhes, 'Resultado: UP');
            assert.match(resposta.json[1].detalhes, /na ref dev$/);
        });

        test('mutação recusada (400 ou 404) não registra nada', async () => {
            const backend = await criarBackend();
            const gateway = await criarGateway();
            await enviar('PUT', `/v1/backends/${backend.id}`, { nome: 'a'.repeat(101) });
            await post(`/v1/backends/${backend.id}/runpipe?ref=`);
            await enviar('PUT', `/v1/gateways/${gateway.id}`, { porta: '1' });
            await enviar('POST', '/v1/backends', {});

            assert.deepEqual(acoesDe(await get(`/v1/auditoria/backends/${backend.id}`)), ['CRIAR']);
            assert.deepEqual(acoesDe(await get(`/v1/auditoria/gateways/${gateway.id}`)), ['CRIAR']);
        });

        test('gateway e backend com o mesmo id têm históricos separados', async () => {
            const antesGateway = (await get('/v1/auditoria/gateways/1')).json.length;
            const antesBackend = (await get('/v1/auditoria/backends/1')).json.length;

            await post('/v1/backends/1/verificar');
            await pedir(servidor, 'PATCH', '/v1/gateways/1/desativar');

            const gateway = (await get('/v1/auditoria/gateways/1')).json;
            const backend = (await get('/v1/auditoria/backends/1')).json;
            assert.equal(gateway.length, antesGateway + 1);
            assert.equal(backend.length, antesBackend + 1);
            assert.equal(gateway[0].acao, 'DESATIVAR');
            assert.equal(backend[0].acao, 'VERIFICAR');
        });

        test('ATUALIZAR de corpo sem campos conhecidos diz "nenhum"', async () => {
            const backend = await criarBackend();
            await enviar('PUT', `/v1/backends/${backend.id}`, { campoInventado: 1 });
            assert.equal((await get(`/v1/auditoria/backends/${backend.id}`)).json[0].detalhes, 'Campos: nenhum');
        });
    });
});

describe('mock-server com dados antigos (backendId que não existe mais)', () => {
    let servidor;
    let pastaTemporaria;

    before(async () => {
        // Cópia do servidor com o gateway 1 apontando para um backend que não existe:
        // a escrita barra esse caso, então só dado antigo ou editado à mão chega assim.
        pastaTemporaria = mkdtempSync(join(tmpdir(), 'mock-server-teste-'));
        const arquivos = ['server.mjs', 'validacao.mjs', 'validacao-backend.mjs', 'simulacao.mjs', 'auditoria.mjs', 'data'];
        for (const arquivo of arquivos) {
            cpSync(join(PASTA, arquivo), join(pastaTemporaria, arquivo), { recursive: true });
        }
        const arquivoDeGateways = join(pastaTemporaria, 'data/gateways.json');
        const gateways = JSON.parse(readFileSync(arquivoDeGateways, 'utf8'));
        gateways[0].backendIds = [1, 999];
        writeFileSync(arquivoDeGateways, JSON.stringify(gateways));

        servidor = await iniciarServidor(pastaTemporaria);
    });
    after(async () => {
        await derrubar(servidor);
        rmSync(pastaTemporaria, { recursive: true, force: true });
    });

    test('GET ignora o id inexistente em `backends` em vez de dar erro 500', async () => {
        const resposta = await pedir(servidor, 'GET', '/v1/gateways/1');
        assert.equal(resposta.status, 200);
        assert.deepEqual(resposta.json.backends.map(({ id }) => id), [1]);
        // O id órfão continua em backendIds: o mock só não o projeta.
        assert.deepEqual(resposta.json.backendIds, [1, 999]);
    });

    test('a listagem também não quebra', async () => {
        const resposta = await pedir(servidor, 'GET', '/v1/gateways');
        assert.equal(resposta.status, 200);
        assert.equal(resposta.json.length, 3);
    });
});
