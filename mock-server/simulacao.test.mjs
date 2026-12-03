import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
    agora, statusAgregado, resultadoVerificacao, detalhesErroDe, detalhesBancoDe,
    contagemApis, novoPipeline, avancarPipeline,
} from './simulacao.mjs';

describe('agora', () => {
    test('tem sempre 20 caracteres, no formato 2026-12-03T10:00:00Z', () => {
        assert.equal(agora().length, 20);
        assert.match(agora(), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    });
});

describe('statusAgregado', () => {
    test('sem backends é UNKNOWN', () => {
        assert.equal(statusAgregado([]), 'UNKNOWN');
    });

    // Todas as combinações de dois backends (a ordem não importa, ver o teste seguinte).
    const combinacoes = [
        [['UP', 'UP'], 'UP'],
        [['DOWN', 'DOWN'], 'DOWN'],
        [['UNKNOWN', 'UNKNOWN'], 'UNKNOWN'],
        [['DEGRADED', 'DEGRADED'], 'DEGRADED'],
        [['UP', 'DOWN'], 'DEGRADED'],
        [['UP', 'DEGRADED'], 'DEGRADED'],
        [['UP', 'UNKNOWN'], 'DEGRADED'],
        [['DOWN', 'DEGRADED'], 'DEGRADED'],
        [['DOWN', 'UNKNOWN'], 'DEGRADED'],
        [['DEGRADED', 'UNKNOWN'], 'DEGRADED'],
    ];
    for (const [statuses, esperado] of combinacoes) {
        test(`${statuses.join(' + ')} => ${esperado}`, () => {
            assert.equal(statusAgregado(statuses), esperado);
        });
    }

    test('a ordem dos backends não muda o resultado', () => {
        for (const [statuses, esperado] of combinacoes) {
            assert.equal(statusAgregado([...statuses].reverse()), esperado, statuses.join(' + '));
        }
    });

    test('um backend só devolve o próprio status', () => {
        for (const status of ['UP', 'DOWN', 'DEGRADED', 'UNKNOWN']) {
            assert.equal(statusAgregado([status]), status);
        }
    });

    test('três ou mais: todos iguais mantém; qualquer mistura é DEGRADED', () => {
        assert.equal(statusAgregado(['UP', 'UP', 'UP']), 'UP');
        assert.equal(statusAgregado(['UP', 'UP', 'DOWN']), 'DEGRADED');
        assert.equal(statusAgregado(['DOWN', 'UNKNOWN', 'UNKNOWN']), 'DEGRADED');
    });
});

describe('resultadoVerificacao', () => {
    for (const status of ['UP', 'DOWN', 'DEGRADED']) {
        test(`${status} é mantido, mesmo com URL de health válida`, () => {
            assert.equal(resultadoVerificacao({ status, urlHealthCheck: 'https://x.local/health' }), status);
        });
    }

    test('UNKNOWN com URL https vira UP', () => {
        assert.equal(resultadoVerificacao({ status: 'UNKNOWN', urlHealthCheck: 'https://x.local/health' }), 'UP');
    });

    test('UNKNOWN com URL http vira UP', () => {
        assert.equal(resultadoVerificacao({ status: 'UNKNOWN', urlHealthCheck: 'http://x.local/health' }), 'UP');
    });

    test('UNKNOWN com URL vazia, sem protocolo ou ausente vira DOWN', () => {
        assert.equal(resultadoVerificacao({ status: 'UNKNOWN', urlHealthCheck: '' }), 'DOWN');
        assert.equal(resultadoVerificacao({ status: 'UNKNOWN', urlHealthCheck: 'x.local/health' }), 'DOWN');
        assert.equal(resultadoVerificacao({ status: 'UNKNOWN', urlHealthCheck: 'ftp://x.local' }), 'DOWN');
        assert.equal(resultadoVerificacao({ status: 'UNKNOWN' }), 'DOWN');
    });
});

describe('textos por status', () => {
    test('detalhesErroDe', () => {
        assert.equal(detalhesErroDe('DOWN'), 'Falha simulada: servidor fora do ar');
        assert.equal(detalhesErroDe('DEGRADED'), 'Resposta lenta simulada');
        assert.equal(detalhesErroDe('UP'), '');
        assert.equal(detalhesErroDe('UNKNOWN'), '');
    });

    test('detalhesBancoDe tem um texto diferente para cada status', () => {
        const textos = ['UP', 'DOWN', 'DEGRADED', 'UNKNOWN'].map(detalhesBancoDe);
        assert.equal(new Set(textos).size, 4);
        assert.ok(textos.every((texto) => texto.length > 0));
    });
});

describe('contagemApis', () => {
    test('totalEndpoints = 2 + 3*id e totalOperacoes = 2 * totalEndpoints', () => {
        assert.deepEqual(contagemApis(1), { totalEndpoints: 5, totalOperacoes: 10 });
        assert.deepEqual(contagemApis(2), { totalEndpoints: 8, totalOperacoes: 16 });
        assert.deepEqual(contagemApis(10), { totalEndpoints: 32, totalOperacoes: 64 });
    });
});

describe('novoPipeline', () => {
    const existentes = [
        { id: 1, iid: 1, projectId: 101 },
        { id: 2, iid: 2, projectId: 101 },
        { id: 7, iid: 1, projectId: 202 },
    ];

    test('preenche todos os campos do GitLabPipelineDTO', () => {
        const pipeline = novoPipeline(existentes, { projectId: 202, ref: 'dev', nome: 'Backend Cadastro' });
        assert.deepEqual(Object.keys(pipeline).sort(), [
            'createdAt', 'id', 'iid', 'name', 'projectId', 'ref', 'sha', 'source', 'status', 'updatedAt', 'webUrl',
        ]);
        assert.equal(pipeline.status, 'created');
        assert.equal(pipeline.source, 'api');
        assert.equal(pipeline.ref, 'dev');
        assert.equal(pipeline.projectId, 202);
        assert.equal(pipeline.name, 'Deploy Backend Cadastro');
    });

    test('id continua do maior id de todos os projetos', () => {
        assert.equal(novoPipeline(existentes, { projectId: 101, ref: 'main', nome: 'x' }).id, 8);
    });

    test('iid continua do maior iid do próprio projeto', () => {
        assert.equal(novoPipeline(existentes, { projectId: 101, ref: 'main', nome: 'x' }).iid, 3);
        assert.equal(novoPipeline(existentes, { projectId: 202, ref: 'main', nome: 'x' }).iid, 2);
    });

    test('projeto sem pipeline começa no iid 1, e lista vazia começa no id 1', () => {
        assert.equal(novoPipeline(existentes, { projectId: 999, ref: 'main', nome: 'x' }).iid, 1);
        const primeiro = novoPipeline([], { projectId: 5, ref: 'main', nome: 'x' });
        assert.equal(primeiro.id, 1);
        assert.equal(primeiro.iid, 1);
    });

    test('sha é o id em hexadecimal com zeros à esquerda até 40 caracteres', () => {
        const pipeline = novoPipeline([{ id: 254, iid: 1, projectId: 1 }], { projectId: 1, ref: 'main', nome: 'x' });
        assert.equal(pipeline.id, 255);
        assert.equal(pipeline.sha, '0'.repeat(38) + 'ff');
        assert.equal(pipeline.sha.length, 40);
    });

    test('webUrl aponta para o projeto e o id', () => {
        const pipeline = novoPipeline(existentes, { projectId: 202, ref: 'main', nome: 'x' });
        assert.equal(pipeline.webUrl, 'https://gitlab.exemplo.local/projeto/202/-/pipelines/8');
    });

    test('createdAt e updatedAt têm 20 caracteres e são iguais', () => {
        const pipeline = novoPipeline(existentes, { projectId: 202, ref: 'main', nome: 'x' });
        assert.equal(pipeline.createdAt.length, 20);
        assert.equal(pipeline.updatedAt, pipeline.createdAt);
    });

    test('não altera a lista recebida', () => {
        const copia = structuredClone(existentes);
        novoPipeline(existentes, { projectId: 101, ref: 'main', nome: 'x' });
        assert.deepEqual(existentes, copia);
    });
});

describe('avancarPipeline', () => {
    const antigo = '2020-01-01T00:00:00Z';
    const pipeline = (status) => ({ id: 1, iid: 1, projectId: 1, status, updatedAt: antigo });

    test('created => running, e atualiza o updatedAt (20 caracteres)', () => {
        const avancado = avancarPipeline(pipeline('created'), false);
        assert.equal(avancado.status, 'running');
        assert.notEqual(avancado.updatedAt, antigo);
        assert.equal(avancado.updatedAt.length, 20);
    });

    test('running => success quando o backend não está DOWN', () => {
        const avancado = avancarPipeline(pipeline('running'), false);
        assert.equal(avancado.status, 'success');
        assert.notEqual(avancado.updatedAt, antigo);
    });

    test('running => failed quando o backend do projeto está DOWN', () => {
        const avancado = avancarPipeline(pipeline('running'), true);
        assert.equal(avancado.status, 'failed');
        assert.notEqual(avancado.updatedAt, antigo);
    });

    test('created => running não depende de o backend estar DOWN (o failed só vem no último passo)', () => {
        assert.equal(avancarPipeline(pipeline('created'), true).status, 'running');
    });

    test('sequência completa: created, running, success', () => {
        let atual = pipeline('created');
        const vistos = [atual.status];
        for (let i = 0; i < 2; i++) {
            atual = avancarPipeline(atual, false);
            vistos.push(atual.status);
        }
        assert.deepEqual(vistos, ['created', 'running', 'success']);
    });

    test('sequência com backend DOWN: created, running, failed', () => {
        let atual = pipeline('created');
        const vistos = [atual.status];
        for (let i = 0; i < 2; i++) {
            atual = avancarPipeline(atual, true);
            vistos.push(atual.status);
        }
        assert.deepEqual(vistos, ['created', 'running', 'failed']);
    });

    for (const final of ['success', 'failed']) {
        test(`${final} é final: não muda o status nem o updatedAt`, () => {
            for (const backendDown of [false, true]) {
                const avancado = avancarPipeline(pipeline(final), backendDown);
                assert.equal(avancado.status, final);
                assert.equal(avancado.updatedAt, antigo);
            }
        });
    }

    test('não altera o pipeline recebido', () => {
        const original = pipeline('created');
        avancarPipeline(original, false);
        assert.deepEqual(original, pipeline('created'));
    });
});
