import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarAuditoria, USUARIO } from './auditoria.mjs';

test('o ator é a constante poc-mock', () => {
    assert.equal(USUARIO, 'poc-mock');
});

test('um histórico novo começa vazio', () => {
    assert.deepEqual(criarAuditoria().listar('GATEWAY', 1), []);
});

test('registrar devolve o item com id, entidade, entidadeId, acao, usuario, dataHora e detalhes', () => {
    const { registrar } = criarAuditoria();
    const registro = registrar('GATEWAY', 3, 'CRIAR', 'Gateway criado: x');
    assert.deepEqual(Object.keys(registro).sort(), [
        'acao', 'dataHora', 'detalhes', 'entidade', 'entidadeId', 'id', 'usuario',
    ]);
    assert.equal(registro.id, 1);
    assert.equal(registro.entidade, 'GATEWAY');
    assert.equal(registro.entidadeId, 3);
    assert.equal(registro.acao, 'CRIAR');
    assert.equal(registro.usuario, 'poc-mock');
    assert.equal(registro.detalhes, 'Gateway criado: x');
});

test('dataHora tem 20 caracteres', () => {
    const registro = criarAuditoria().registrar('BACKEND', 1, 'VERIFICAR');
    assert.equal(registro.dataHora.length, 20);
    assert.match(registro.dataHora, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
});

test('detalhes é "" quando não é informado', () => {
    assert.equal(criarAuditoria().registrar('BACKEND', 1, 'VERIFICAR').detalhes, '');
});

test('listar devolve o mais recente primeiro, mesmo com a data repetida no mesmo segundo', () => {
    const { registrar, listar } = criarAuditoria();
    registrar('GATEWAY', 1, 'CRIAR');
    registrar('GATEWAY', 1, 'ATUALIZAR');
    registrar('GATEWAY', 1, 'DESATIVAR');
    assert.deepEqual(listar('GATEWAY', 1).map(({ acao }) => acao), ['DESATIVAR', 'ATUALIZAR', 'CRIAR']);
});

test('os ids são sequenciais na ordem em que os registros foram feitos', () => {
    const { registrar, listar } = criarAuditoria();
    registrar('GATEWAY', 1, 'CRIAR');
    registrar('BACKEND', 5, 'CRIAR');
    registrar('GATEWAY', 1, 'ATUALIZAR');
    assert.deepEqual(listar('GATEWAY', 1).map(({ id }) => id), [3, 1]);
    assert.deepEqual(listar('BACKEND', 5).map(({ id }) => id), [2]);
});

test('listar separa por entidadeId', () => {
    const { registrar, listar } = criarAuditoria();
    registrar('GATEWAY', 1, 'CRIAR');
    registrar('GATEWAY', 2, 'CRIAR');
    assert.equal(listar('GATEWAY', 1).length, 1);
    assert.equal(listar('GATEWAY', 2).length, 1);
    assert.deepEqual(listar('GATEWAY', 3), []);
});

test('listar separa GATEWAY de BACKEND com o mesmo id', () => {
    const { registrar, listar } = criarAuditoria();
    registrar('GATEWAY', 1, 'EXCLUIR');
    registrar('BACKEND', 1, 'VERIFICAR');
    assert.deepEqual(listar('GATEWAY', 1).map(({ acao }) => acao), ['EXCLUIR']);
    assert.deepEqual(listar('BACKEND', 1).map(({ acao }) => acao), ['VERIFICAR']);
});

test('cada criarAuditoria tem o próprio histórico', () => {
    const a = criarAuditoria();
    const b = criarAuditoria();
    a.registrar('GATEWAY', 1, 'CRIAR');
    assert.deepEqual(b.listar('GATEWAY', 1), []);
    assert.equal(b.registrar('GATEWAY', 1, 'CRIAR').id, 1);
});

test('mudar o array devolvido por listar não altera o histórico', () => {
    const { registrar, listar } = criarAuditoria();
    registrar('GATEWAY', 1, 'CRIAR');
    listar('GATEWAY', 1).pop();
    assert.equal(listar('GATEWAY', 1).length, 1);
});
