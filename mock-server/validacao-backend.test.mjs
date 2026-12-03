import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { validarBackend } from './validacao-backend.mjs';

// Corpo mínimo válido de um POST: os 15 campos obrigatórios do BackendCreateDTO.
const base = {
    nome: 'Backend de teste',
    descricao: 'Descrição',
    versao: '1.0.0',
    gitlabId: 301,
    status: 'UP',
    ambiente: 'DEV',
    responsavel: 'equipe.teste',
    baseUrl: 'https://teste.local',
    urlRepo: 'https://gitlab.local/teste',
    urlDocumentacao: 'https://docs.local/teste',
    urlLogs: 'https://logs.local/teste',
    urlHealthCheck: 'https://teste.local/health',
    apiNumero: 'API-010',
    stack: ['Java'],
    techTags: ['teste'],
};

const OBRIGATORIOS = Object.keys(base);

// Backend já guardado: a presença dele é o que faz a chamada valer como PUT.
const atual = { id: 1, ...base };

const camposDos = (erros) => erros.map(({ campo }) => campo);

describe('corpo', () => {
    test('POST válido devolve o backend sem erros', () => {
        const { erros, backend } = validarBackend(base);
        assert.deepEqual(erros, []);
        assert.deepEqual(backend, base);
    });

    for (const [nome, corpo] of [['array', [1]], ['texto', 'abc'], ['número', 42], ['null', null], ['ausente', undefined]]) {
        test(`${nome} não é objeto`, () => {
            const { erros, backend } = validarBackend(corpo);
            assert.deepEqual(erros, [{ campo: 'corpo', mensagem: 'Envie um objeto JSON' }]);
            assert.equal(backend, null);
        });
    }

    test('campos fora do swagger (id, gatewayId, qualquer outro) são ignorados', () => {
        const { erros, backend } = validarBackend({ ...base, id: 99, gatewayId: 7, extra: 'x' });
        assert.deepEqual(erros, []);
        assert.deepEqual(backend, base);
    });

    test('não altera o corpo recebido nem o backend atual', () => {
        const corpo = { ...base };
        const copiaDoAtual = structuredClone(atual);
        validarBackend(corpo, atual);
        assert.deepEqual(corpo, base);
        assert.deepEqual(atual, copiaDoAtual);
    });
});

describe('campos obrigatórios no POST', () => {
    for (const campo of OBRIGATORIOS) {
        test(`sem ${campo}`, () => {
            const { [campo]: _removido, ...semOCampo } = base;
            const { erros, backend } = validarBackend(semOCampo);
            assert.deepEqual(erros, [{ campo, mensagem: 'Campo obrigatório' }]);
            assert.equal(backend, null);
        });
    }

    test('corpo vazio gera um erro para cada um dos 15 obrigatórios, na ordem do swagger', () => {
        const { erros } = validarBackend({});
        assert.deepEqual(camposDos(erros), [
            'nome', 'descricao', 'versao', 'gitlabId', 'status', 'ambiente', 'responsavel', 'baseUrl',
            'urlRepo', 'urlDocumentacao', 'urlLogs', 'urlHealthCheck', 'apiNumero', 'stack', 'techTags',
        ]);
    });

    test('texto vazio e listas vazias bastam (o swagger tem minLength 0)', () => {
        const { erros } = validarBackend({
            ...base, nome: '', descricao: '', baseUrl: '', apiNumero: '', stack: [], techTags: [],
        });
        assert.deepEqual(erros, []);
    });

    test('ultimoStatus, detalhesErro e dataUltimaVerificacao não são obrigatórios', () => {
        assert.deepEqual(validarBackend(base).erros, []);
    });
});

describe('PUT', () => {
    test('corpo vazio é aceito: nenhum campo é obrigatório', () => {
        const { erros, backend } = validarBackend({}, atual);
        assert.deepEqual(erros, []);
        assert.deepEqual(backend, {});
    });

    test('corpo parcial devolve só o que foi enviado', () => {
        const { erros, backend } = validarBackend({ nome: 'Novo nome', ultimoStatus: 'DOWN' }, atual);
        assert.deepEqual(erros, []);
        assert.deepEqual(backend, { nome: 'Novo nome', ultimoStatus: 'DOWN' });
    });

    test('campos enviados seguem as mesmas regras do POST', () => {
        const { erros } = validarBackend({ nome: 'a'.repeat(101), ambiente: 'XYZ' }, atual);
        assert.deepEqual(camposDos(erros), ['nome', 'ambiente']);
    });
});

describe('tamanho máximo (maxLength do swagger)', () => {
    const maximos = {
        nome: 100, descricao: 255, versao: 20, responsavel: 20,
        baseUrl: 255, urlRepo: 255, urlDocumentacao: 255, urlLogs: 255, urlHealthCheck: 255,
    };
    for (const [campo, maximo] of Object.entries(maximos)) {
        test(`${campo}: ${maximo} caracteres passa, ${maximo + 1} não`, () => {
            assert.deepEqual(validarBackend({ ...base, [campo]: 'a'.repeat(maximo) }).erros, []);
            const { erros } = validarBackend({ ...base, [campo]: 'a'.repeat(maximo + 1) });
            assert.deepEqual(erros, [{ campo, mensagem: `Deve ter no máximo ${maximo} caracteres` }]);
        });
    }

    test('dataUltimaVerificacao: no PUT o limite é 20', () => {
        assert.deepEqual(validarBackend({ dataUltimaVerificacao: '2026-12-03T10:00:00Z' }, atual).erros, []);
        const { erros } = validarBackend({ dataUltimaVerificacao: '2026-12-03T10:00:00.000Z' }, atual);
        assert.deepEqual(erros, [{ campo: 'dataUltimaVerificacao', mensagem: 'Deve ter no máximo 20 caracteres' }]);
    });

    test('dataUltimaVerificacao: no POST não há limite (BackendCreateDTO não tem maxLength)', () => {
        const { erros } = validarBackend({ ...base, dataUltimaVerificacao: '2026-12-03T10:00:00.000Z' });
        assert.deepEqual(erros, []);
    });

    test('apiNumero e detalhesErro não têm limite', () => {
        const { erros } = validarBackend({ ...base, apiNumero: 'a'.repeat(500), detalhesErro: 'b'.repeat(500) });
        assert.deepEqual(erros, []);
    });
});

describe('valores aceitos (enum do swagger)', () => {
    for (const campo of ['status', 'ultimoStatus']) {
        test(`${campo} aceita UP, DOWN, DEGRADED e UNKNOWN`, () => {
            for (const valor of ['UP', 'DOWN', 'DEGRADED', 'UNKNOWN']) {
                assert.deepEqual(validarBackend({ ...base, [campo]: valor }).erros, [], valor);
            }
        });

        test(`${campo} recusa valor fora da lista (inclusive minúsculo)`, () => {
            for (const valor of ['up', 'OK', '', 1, null]) {
                const { erros } = validarBackend({ ...base, [campo]: valor });
                assert.deepEqual(erros, [{
                    campo,
                    mensagem: 'Deve ser um destes valores: UP, DOWN, DEGRADED, UNKNOWN',
                }], String(valor));
            }
        });
    }

    test('ambiente aceita DEV, HML e PRD', () => {
        for (const valor of ['DEV', 'HML', 'PRD']) {
            assert.deepEqual(validarBackend({ ...base, ambiente: valor }).erros, [], valor);
        }
    });

    test('ambiente recusa valor fora da lista', () => {
        for (const valor of ['dev', 'PROD', '', 1, null]) {
            const { erros } = validarBackend({ ...base, ambiente: valor });
            assert.deepEqual(erros, [{ campo: 'ambiente', mensagem: 'Deve ser um destes valores: DEV, HML, PRD' }], String(valor));
        }
    });
});

describe('tipos', () => {
    for (const campo of ['nome', 'descricao', 'versao', 'responsavel', 'baseUrl', 'urlRepo',
        'urlDocumentacao', 'urlLogs', 'urlHealthCheck', 'apiNumero', 'detalhesErro', 'dataUltimaVerificacao']) {
        test(`${campo} precisa ser texto`, () => {
            for (const valor of [123, true, null, ['a'], {}]) {
                const { erros } = validarBackend({ ...base, [campo]: valor });
                assert.deepEqual(erros, [{ campo, mensagem: 'Deve ser texto' }], JSON.stringify(valor));
            }
        });
    }

    test('gitlabId precisa ser inteiro', () => {
        for (const valor of ['201', 1.5, null, true, NaN]) {
            const { erros } = validarBackend({ ...base, gitlabId: valor });
            assert.deepEqual(erros, [{ campo: 'gitlabId', mensagem: 'Deve ser um número inteiro' }], String(valor));
        }
    });

    for (const campo of ['stack', 'techTags']) {
        test(`${campo} precisa ser lista de textos`, () => {
            for (const valor of ['Java', ['Java', 1], [null], {}, null]) {
                const { erros } = validarBackend({ ...base, [campo]: valor });
                assert.deepEqual(erros, [{ campo, mensagem: 'Deve ser uma lista de textos' }], JSON.stringify(valor));
            }
        });
    }

    test('URL não tem o formato conferido (o swagger só tem maxLength)', () => {
        const { erros } = validarBackend({ ...base, baseUrl: 'isto não é uma URL' });
        assert.deepEqual(erros, []);
    });
});

test('vários campos inválidos geram um erro por campo', () => {
    const { erros, backend } = validarBackend({ ...base, nome: 5, status: 'X', gitlabId: 'a', stack: 'Java' });
    assert.deepEqual(camposDos(erros).sort(), ['gitlabId', 'nome', 'stack', 'status']);
    assert.equal(backend, null);
});
