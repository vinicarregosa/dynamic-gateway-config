import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarGateway } from './validacao.mjs';

// Dados de apoio, no mesmo formato de data/plugins.json e data/attributes/*.json.
const plugins = [
    { id: 'kong', name: 'Kong' },
    { id: '3scale', name: '3scale' },
    { id: 'estranho', name: 'Plugin com tipo desconhecido' },
];

const atributosPorPlugin = {
    kong: {
        attributes: [
            { name: 'endpoint', type: 'url', values: [], default: '' },
            { name: 'environment', type: 'select', values: ['development', 'production'], default: 'development' },
        ],
    },
    '3scale': {
        attributes: [
            { name: 'adminPortal', type: 'url', values: [], default: '' },
            { name: 'deployment', type: 'select', values: ['hosted', 'self-managed'], default: 'hosted' },
        ],
    },
    estranho: {
        attributes: [{ name: 'observacao', type: 'texto-livre', values: [], default: '' }],
    },
};

// Corpo mínimo válido de um POST.
const base = { nome: 'x', contextPath: '/x', backendIds: [1] };

// Atalho: chama a validação e devolve só o resultado.
function validar(corpo, atual) {
    return validarGateway(corpo, plugins, atributosPorPlugin, atual);
}

test('POST sem campos obrigatórios gera um erro por campo', () => {
    const { erros, gateway } = validar({});
    assert.deepEqual(erros.map(({ campo }) => campo), ['nome', 'contextPath', 'backendIds']);
    assert.equal(gateway, null);
});

test('campo comum inválido: porta, rateLimit, enderecoIp e tentativasRetentativa', () => {
    const { erros } = validar({
        ...base,
        porta: '808',
        rateLimit: 0,
        enderecoIp: '999.1.1.1',
        tentativasRetentativa: 11,
    });
    assert.deepEqual(
        erros.map(({ campo }) => campo).sort(),
        ['enderecoIp', 'porta', 'rateLimit', 'tentativasRetentativa'],
    );
});

test('campo comum acima do maxLength do swagger é rejeitado', () => {
    const { erros } = validar({ ...base, nome: 'a'.repeat(101) });
    assert.deepEqual(erros.map(({ campo }) => campo), ['nome']);
});

test('PUT aceita corpo parcial, mas os campos presentes seguem as regras', () => {
    const atual = { id: 1, nome: 'a', contextPath: '/a', backendIds: [1] };
    assert.deepEqual(validar({ descricao: 'nova' }, atual).erros, []);
    assert.deepEqual(validar({ porta: '12345' }, atual).erros.map(({ campo }) => campo), ['porta']);
});

test('chave de configuracao não declarada em attributes gera erro', () => {
    const { erros } = validar({ ...base, plugin: 'kong', configuracao: { naoExiste: 'a' } });
    assert.equal(erros.length, 1);
    assert.equal(erros[0].campo, 'configuracao.naoExiste');
});

test('select fora de values gera erro', () => {
    const { erros } = validar({ ...base, plugin: 'kong', configuracao: { environment: 'foo' } });
    assert.equal(erros.length, 1);
    assert.equal(erros[0].campo, 'configuracao.environment');
});

test('url inválida gera erro; vazia e https são aceitas', () => {
    const invalidas = ['abc', 'ftp://servidor.com', 'javascript:alert(1)'];
    for (const endpoint of invalidas) {
        const { erros } = validar({ ...base, plugin: 'kong', configuracao: { endpoint } });
        assert.equal(erros.length, 1, `deveria rejeitar ${endpoint}`);
        assert.equal(erros[0].campo, 'configuracao.endpoint');
    }
    for (const endpoint of ['', 'https://kong.empresa.com', 'http://localhost:8001']) {
        const { erros } = validar({ ...base, plugin: 'kong', configuracao: { endpoint } });
        assert.deepEqual(erros, [], `deveria aceitar "${endpoint}"`);
    }
});

test('tipo desconhecido aceita apenas string', () => {
    const ok = validar({ ...base, plugin: 'estranho', configuracao: { observacao: 'qualquer texto' } });
    assert.deepEqual(ok.erros, []);

    const ruim = validar({ ...base, plugin: 'estranho', configuracao: { observacao: 123 } });
    assert.equal(ruim.erros.length, 1);
    assert.equal(ruim.erros[0].campo, 'configuracao.observacao');
});

test('plugin inexistente gera erro', () => {
    const { erros } = validar({ ...base, plugin: 'apigee' });
    assert.equal(erros.length, 1);
    assert.equal(erros[0].campo, 'plugin');
});

test('configuracao sem plugin gera erro', () => {
    const { erros } = validar({ ...base, configuracao: { environment: 'production' } });
    assert.equal(erros.length, 1);
    assert.equal(erros[0].campo, 'configuracao');
});

test('PUT com plugin diferente do armazenado gera erro', () => {
    const atual = { id: 1, ...base, plugin: 'kong', configuracao: {} };
    const { erros } = validar({ plugin: '3scale' }, atual);
    assert.equal(erros.length, 1);
    assert.equal(erros[0].campo, 'plugin');
});

test('PUT com o mesmo plugin é aceito; sem plugin no corpo usa o armazenado', () => {
    const atual = { id: 1, ...base, plugin: 'kong', configuracao: { endpoint: '', environment: 'development' } };

    assert.deepEqual(validar({ plugin: 'kong' }, atual).erros, []);

    // Sem plugin no corpo, a configuracao é validada contra o kong (o armazenado).
    const ruim = validar({ configuracao: { environment: 'foo' } }, atual);
    assert.equal(ruim.erros[0].campo, 'configuracao.environment');
});

test('PUT com configuracao substitui o bloco inteiro e preenche defaults', () => {
    const atual = { id: 1, ...base, plugin: 'kong', configuracao: { endpoint: 'https://a.com', environment: 'production' } };
    const { erros, gateway } = validar({ configuracao: { environment: 'development' } }, atual);
    assert.deepEqual(erros, []);
    // endpoint antigo não é mantido: o bloco foi trocado e o que faltou virou default.
    assert.deepEqual(gateway.configuracao, { endpoint: '', environment: 'development' });
});

test('PUT sem configuracao não devolve configuracao (nada muda)', () => {
    const atual = { id: 1, ...base, plugin: 'kong', configuracao: { endpoint: '', environment: 'production' } };
    const { gateway } = validar({ nome: 'novo' }, atual);
    assert.deepEqual(gateway, { nome: 'novo' });
});

test('atributo ausente é preenchido com o default', () => {
    const { erros, gateway } = validar({ ...base, plugin: 'kong', configuracao: { endpoint: 'https://kong.empresa.com' } });
    assert.deepEqual(erros, []);
    assert.deepEqual(gateway.configuracao, { endpoint: 'https://kong.empresa.com', environment: 'development' });
});

test('POST com plugin e sem configuracao recebe todos os defaults', () => {
    const { erros, gateway } = validar({ ...base, plugin: '3scale' });
    assert.deepEqual(erros, []);
    assert.deepEqual(gateway.configuracao, { adminPortal: '', deployment: 'hosted' });
});

test('caso válido devolve o gateway normalizado, sem campos desconhecidos', () => {
    const { erros, gateway } = validar({
        ...base,
        id: 99,
        backends: [],
        porta: '8080',
        enderecoIp: '192.168.1.10',
        rateLimit: 1000,
        plugin: 'kong',
        configuracao: { endpoint: 'https://kong.empresa.com', environment: 'production' },
    });
    assert.deepEqual(erros, []);
    assert.deepEqual(gateway, {
        nome: 'x',
        contextPath: '/x',
        backendIds: [1],
        porta: '8080',
        enderecoIp: '192.168.1.10',
        rateLimit: 1000,
        plugin: 'kong',
        configuracao: { endpoint: 'https://kong.empresa.com', environment: 'production' },
    });
});

test('POST sem plugin é aceito', () => {
    const { erros, gateway } = validar(base);
    assert.deepEqual(erros, []);
    assert.deepEqual(gateway, base);
});

test('corpo que não é objeto gera erro', () => {
    assert.equal(validar(undefined).erros[0].campo, 'corpo');
    assert.equal(validar([]).erros[0].campo, 'corpo');
});

test('PUT com plugin em gateway que não tem plugin é recusado, com mensagem do caso real', () => {
    const atual = { id: 1, ...base };
    const { erros, gateway } = validar({ plugin: 'kong' }, atual);
    assert.deepEqual(erros, [{
        campo: 'plugin',
        mensagem: 'Este gateway não tem provedor; atribuir um provedor depois do cadastro não é suportado',
    }]);
    assert.equal(gateway, null);
});

test('PUT com plugin diferente do armazenado mantém a mensagem de troca', () => {
    const atual = { id: 1, ...base, plugin: 'kong', configuracao: {} };
    const { erros } = validar({ plugin: '3scale' }, atual);
    assert.equal(erros[0].mensagem, 'Não é possível trocar o plugin de um gateway existente');
});

test('tag com 101 caracteres é rejeitada; com 100 é aceita', () => {
    const longa = validar({ ...base, tags: ['a'.repeat(101)] });
    assert.deepEqual(longa.erros.map(({ campo }) => campo), ['tags']);
    assert.deepEqual(validar({ ...base, tags: ['a'.repeat(100)] }).erros, []);
});

test('ativo que não é booleano é rejeitado', () => {
    for (const ativo of ['true', 1, null]) {
        const { erros } = validar({ ...base, ativo });
        assert.deepEqual(erros.map(({ campo }) => campo), ['ativo'], `deveria rejeitar ${JSON.stringify(ativo)}`);
    }
    assert.deepEqual(validar({ ...base, ativo: false }).erros, []);
});

test('configuracao como array ou como null é rejeitada (com e sem plugin)', () => {
    for (const configuracao of [[], null]) {
        for (const plugin of [undefined, 'kong']) {
            const { erros } = validar({ ...base, plugin, configuracao });
            assert.deepEqual(
                erros,
                [{ campo: 'configuracao', mensagem: 'Deve ser um objeto' }],
                `plugin=${plugin}, configuracao=${JSON.stringify(configuracao)}`,
            );
        }
    }
});

test('plugin null é rejeitado como "Deve ser texto" (no POST e no PUT)', () => {
    const esperado = [{ campo: 'plugin', mensagem: 'Deve ser texto' }];
    assert.deepEqual(validar({ ...base, plugin: null }).erros, esperado);

    const atual = { id: 1, ...base, plugin: 'kong', configuracao: {} };
    assert.deepEqual(validar({ plugin: null }, atual).erros, esperado);
});

// Comportamento ATUAL, registrado de propósito: campos opcionais com null (comum em clientes
// que serializam o objeto inteiro) viram erro. Pode ser um problema; está no relatório da revisão.
test('campo opcional com null é rejeitado hoje (descricao: "Deve ser texto")', () => {
    const { erros } = validar({ ...base, descricao: null });
    assert.deepEqual(erros, [{ campo: 'descricao', mensagem: 'Deve ser texto' }]);
});
