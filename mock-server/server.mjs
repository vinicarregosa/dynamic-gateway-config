import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { validarGateway } from './validacao.mjs';
import { validarBackend } from './validacao-backend.mjs';
import {
  agora,
  statusAgregado,
  resultadoVerificacao,
  detalhesErroDe,
  detalhesBancoDe,
  contagemApis,
  novoPipeline,
  avancarPipeline,
} from './simulacao.mjs';
import { criarAuditoria } from './auditoria.mjs';

const PORT = Number(process.env.PORT ?? 3001);
const DATA_DIR = new URL('./data/', import.meta.url);

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
};

async function readJson(path) {
  const content = await readFile(new URL(path, DATA_DIR), 'utf8');
  return JSON.parse(content);
}

const gateways = await readJson('gateways.json');
const backends = await readJson('backends.json');
const pipelines = await readJson('pipelines.json');
const versoesGitlab = await readJson('versoes-gitlab.json');
const auditoria = criarAuditoria();
let nextGatewayId = Math.max(...gateways.map(({ id }) => id)) + 1;
let nextBackendId = Math.max(...backends.map(({ id }) => id)) + 1;

function sendText(res, status, text) {
  res.writeHead(status, { ...CORS_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(text);
}

function sendJson(res, status, body) {
  res.writeHead(status, { ...CORS_HEADERS, 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function sendError(res, status, message, errors) {
  const body = { status, message, timestamp: agora() };
  if (errors) body.errors = errors;
  sendJson(res, status, body);
}

async function readBody(req) {
  req.setEncoding('utf8');
  let text = '';
  for await (const chunk of req) {
    text += chunk;
  }
  if (text === '') return undefined;
  try {
    return JSON.parse(text);
  } catch {
    const error = new Error('JSON inválido');
    error.status = 400;
    throw error;
  }
}

function backendsVinculados(gateway) {
  return gateway.backendIds.flatMap((backendId) => {
    const backend = backends.find(({ id }) => id === backendId);
    return backend ? [backend] : [];
  });
}

function withBackends(gateway) {
  const resumo = backendsVinculados(gateway).map(({ id, descricao, status, baseUrl }) => ({
    id,
    descricao,
    status,
    baseUrl,
  }));
  return { ...gateway, backends: resumo };
}

function findGateway(res, idText) {
  const gateway = gateways.find(({ id }) => id === Number(idText));
  if (!gateway) {
    sendError(res, 404, 'Gateway não encontrado');
  }
  return gateway;
}

function findBackend(res, idText) {
  const backend = backends.find(({ id }) => id === Number(idText));
  if (!backend) {
    sendError(res, 404, 'Backend não encontrado');
  }
  return backend;
}

function camposEnviados(valid) {
  const campos = Object.keys(valid);
  return campos.length > 0 ? `Campos: ${campos.join(', ')}` : 'Campos: nenhum';
}

async function readValidGateway(req, res, atual) {
  const body = await readBody(req);
  const plugins = await readJson('plugins.json');
  const attributesByPlugin = {};
  for (const { id } of plugins) {
    attributesByPlugin[id] = await readJson(`attributes/${id}.json`);
  }

  const { erros, gateway } = validarGateway(body, plugins, attributesByPlugin, atual);
  if (erros.length > 0) {
    sendError(res, 400, 'Dados inválidos', erros);
    return undefined;
  }

  const missing = (gateway.backendIds ?? []).filter(
    (backendId) => !backends.some(({ id }) => id === backendId),
  );
  if (missing.length > 0) {
    sendError(res, 400, 'Dados inválidos', [
      { campo: 'backendIds', mensagem: `Backend não encontrado: ${missing.join(', ')}` },
    ]);
    return undefined;
  }
  return gateway;
}

async function readValidBackend(req, res, atual) {
  const body = await readBody(req);
  const { erros, backend } = validarBackend(body, atual);
  if (erros.length > 0) {
    sendError(res, 400, 'Dados inválidos', erros);
    return undefined;
  }
  return backend;
}

function saudeDoBackend(backend) {
  return {
    id: backend.id,
    nome: backend.nome,
    urlHealthCheck: backend.urlHealthCheck,
    ultimoStatus: backend.ultimoStatus ?? 'UNKNOWN',
    dataUltimaVerificacao: backend.dataUltimaVerificacao ?? '',
    detalhesErro: backend.detalhesErro ?? '',
  };
}

function versaoGitlabDe(backend) {
  return versoesGitlab[backend.gitlabId] ?? backend.versao;
}

function responderPipelineEAvancar(res, pipeline, backendDown) {
  pipelines[pipelines.indexOf(pipeline)] = avancarPipeline(pipeline, backendDown);
  sendJson(res, 200, pipeline);
}

function pipelinesDoProjeto(projectId) {
  return pipelines
    .filter((pipeline) => pipeline.projectId === projectId)
    .sort((a, b) => b.id - a.id);
}

async function handleRequest(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }

  const { pathname, searchParams } = new URL(req.url, 'http://localhost');
  const attributesRoute = pathname.match(/^\/plugins\/([^/]+)\/attributes$/);
  const gatewayRoute = pathname.match(/^\/v1\/gateways\/([^/]+)$/);
  const gatewayActionRoute = pathname.match(/^\/v1\/gateways\/([^/]+)\/(ativar|desativar)$/);
  const backendRoute = pathname.match(/^\/v1\/backends\/([^/]+)$/);
  const gatewayLeituraRoute = pathname.match(
    /^\/v1\/gateways\/([^/]+)\/(versao|status|pipelines|pipeline\/status|endpoints\/contagem)$/,
  );
  const backendLeituraRoute = pathname.match(
    /^\/v1\/backends\/([^/]+)\/(status|statuspipe|versao|versao\/validar|db\/status|apis\/contagem)$/,
  );
  const backendAcaoRoute = pathname.match(/^\/v1\/backends\/([^/]+)\/(verificar|runpipe)$/);
  const auditoriaRoute = pathname.match(/^\/v1\/auditoria\/(gateways|backends)\/([^/]+)$/);

  if (req.method === 'GET' && pathname === '/plugins') {
    sendJson(res, 200, await readJson('plugins.json'));
    return;
  }
  if (req.method === 'GET' && attributesRoute) {
    const plugins = await readJson('plugins.json');
    const plugin = plugins.find(({ id }) => id === attributesRoute[1]);

    if (!plugin) {
      sendError(res, 404, 'Plugin não encontrado');
      return;
    }

    sendJson(res, 200, await readJson(`attributes/${plugin.id}.json`));
    return;
  }

  if (req.method === 'GET' && pathname === '/health') {
    sendJson(res, 200, { status: 'UP', timestamp: agora() });
    return;
  }

  if (req.method === 'GET' && pathname === '/v1/gateways') {
    sendJson(res, 200, gateways.map(withBackends));
    return;
  }

  if (req.method === 'GET' && gatewayRoute) {
    const gateway = findGateway(res, gatewayRoute[1]);
    if (!gateway) return;
    sendJson(res, 200, withBackends(gateway));
    return;
  }

  if (req.method === 'POST' && pathname === '/v1/gateways') {
    const valid = await readValidGateway(req, res);
    if (!valid) return;
    const created = { id: nextGatewayId++, ...valid };
    gateways.push(created);
    auditoria.registrar('GATEWAY', created.id, 'CRIAR', `Gateway criado: ${created.nome}`);
    sendJson(res, 200, withBackends(created));
    return;
  }

  if (req.method === 'PUT' && gatewayRoute) {
    const current = findGateway(res, gatewayRoute[1]);
    if (!current) return;
    const valid = await readValidGateway(req, res, current);
    if (!valid) return;
    const updated = { ...current, ...valid, id: current.id };
    gateways[gateways.indexOf(current)] = updated;
    auditoria.registrar('GATEWAY', updated.id, 'ATUALIZAR', camposEnviados(valid));
    sendJson(res, 200, withBackends(updated));
    return;
  }

  if (req.method === 'DELETE' && gatewayRoute) {
    const gateway = findGateway(res, gatewayRoute[1]);
    if (!gateway) return;
    gateways.splice(gateways.indexOf(gateway), 1);
    auditoria.registrar('GATEWAY', gateway.id, 'EXCLUIR', `Gateway excluído: ${gateway.nome}`);
    res.writeHead(200, CORS_HEADERS);
    res.end();
    return;
  }

  if (req.method === 'PATCH' && gatewayActionRoute) {
    const gateway = findGateway(res, gatewayActionRoute[1]);
    if (!gateway) return;
    gateway.ativo = gatewayActionRoute[2] === 'ativar';
    auditoria.registrar(
      'GATEWAY',
      gateway.id,
      gateway.ativo ? 'ATIVAR' : 'DESATIVAR',
      gateway.ativo ? 'Gateway ativado' : 'Gateway desativado',
    );
    sendJson(res, 200, withBackends(gateway));
    return;
  }

  if (req.method === 'GET' && gatewayLeituraRoute) {
    const gateway = findGateway(res, gatewayLeituraRoute[1]);
    if (!gateway) return;
    const parte = gatewayLeituraRoute[2];

    if (parte === 'versao') {
      sendJson(res, 200, {
        gatewayId: gateway.id,
        nomeGateway: gateway.nome,
        versaoGitlab: versoesGitlab[gateway.gitlabId] ?? '0.0.0',
      });
      return;
    }

    if (parte === 'status') {
      const vinculados = backendsVinculados(gateway);
      const statuses = vinculados.map(({ ultimoStatus }) => ultimoStatus ?? 'UNKNOWN');
      sendJson(res, 200, {
        gatewayId: gateway.id,
        nomeGateway: gateway.nome,
        ativo: gateway.ativo ?? false,
        statusAgregado: statusAgregado(statuses),
        totalBackends: vinculados.length,
        totalUp: statuses.filter((status) => status === 'UP').length,
        totalDown: statuses.filter((status) => status === 'DOWN').length,
        totalUnknown: statuses.filter((status) => status === 'UNKNOWN').length,
        backends: vinculados.map((backend) => ({
          backendId: backend.id,
          nome: backend.nome,
          ultimoStatus: backend.ultimoStatus ?? 'UNKNOWN',
          dataUltimaVerificacao: backend.dataUltimaVerificacao ?? '',
        })),
      });
      return;
    }

    if (parte === 'pipelines') {
      sendJson(res, 200, pipelinesDoProjeto(gateway.gitlabId));
      return;
    }

    if (parte === 'pipeline/status') {
      const pipelineId = searchParams.get('pipelineId');
      if (pipelineId !== null && !/^\d+$/.test(pipelineId)) {
        sendError(res, 400, 'pipelineId deve ser um número inteiro');
        return;
      }
      const doProjeto = pipelinesDoProjeto(gateway.gitlabId);
      const pipeline =
        pipelineId === null ? doProjeto[0] : doProjeto.find(({ id }) => id === Number(pipelineId));
      if (!pipeline) {
        sendError(res, 404, 'Pipeline não encontrado');
        return;
      }
      responderPipelineEAvancar(res, pipeline, false);
      return;
    }

    sendJson(res, 200, {
      gatewayId: gateway.id,
      nomeGateway: gateway.nome,
      totalBackends: backendsVinculados(gateway).length,
      fonte: 'backends vinculados (simulado)',
    });
    return;
  }

  if (req.method === 'GET' && pathname === '/v1/backends') {
    const page = Number(searchParams.get('page') ?? 0);
    const size = Number(searchParams.get('size') ?? 10);
    if (!Number.isInteger(page) || page < 0 || !Number.isInteger(size) || size < 1) {
      sendError(res, 400, 'page deve ser inteiro >= 0 e size inteiro >= 1');
      return;
    }

    const ambiente = searchParams.get('ambiente');
    const status = searchParams.get('status');
    const filtered = backends.filter(
      (backend) =>
        (!ambiente || backend.ambiente === ambiente) && (!status || backend.status === status),
    );

    const start = page * size;
    const content = filtered.slice(start, start + size);
    sendJson(res, 200, {
      totalElements: filtered.length,
      totalPages: Math.ceil(filtered.length / size),
      size,
      content,
      number: page,
      numberOfElements: content.length,
      first: page === 0,
      last: start + size >= filtered.length,
      empty: content.length === 0,
    });
    return;
  }

  if (req.method === 'GET' && backendRoute) {
    const backend = backends.find(({ id }) => id === Number(backendRoute[1]));
    if (!backend) {
      sendError(res, 404, 'Backend não encontrado');
      return;
    }
    sendJson(res, 200, backend);
    return;
  }

  if (req.method === 'POST' && pathname === '/v1/backends') {
    const valid = await readValidBackend(req, res);
    if (!valid) return;
    const created = {
      ultimoStatus: 'UNKNOWN',
      detalhesErro: '',
      dataUltimaVerificacao: agora(),
      ...valid,
      id: nextBackendId++,
    };
    backends.push(created);
    auditoria.registrar('BACKEND', created.id, 'CRIAR', `Backend criado: ${created.nome}`);
    sendJson(res, 200, created);
    return;
  }

  if (req.method === 'PUT' && backendRoute) {
    const current = findBackend(res, backendRoute[1]);
    if (!current) return;
    const valid = await readValidBackend(req, res, current);
    if (!valid) return;
    const updated = { ...current, ...valid, id: current.id };
    backends[backends.indexOf(current)] = updated;
    auditoria.registrar('BACKEND', updated.id, 'ATUALIZAR', camposEnviados(valid));
    sendJson(res, 200, updated);
    return;
  }

  if (req.method === 'DELETE' && backendRoute) {
    const backend = findBackend(res, backendRoute[1]);
    if (!backend) return;
    backends.splice(backends.indexOf(backend), 1);
    for (const gateway of gateways) {
      if (!gateway.backendIds.includes(backend.id)) continue;
      gateway.backendIds = gateway.backendIds.filter((id) => id !== backend.id);
      auditoria.registrar(
        'GATEWAY',
        gateway.id,
        'ATUALIZAR',
        `Backend ${backend.id} removido de backendIds (backend excluído)`,
      );
    }
    auditoria.registrar('BACKEND', backend.id, 'EXCLUIR', `Backend excluído: ${backend.nome}`);
    res.writeHead(200, CORS_HEADERS);
    res.end();
    return;
  }

  if (req.method === 'GET' && backendLeituraRoute) {
    const backend = findBackend(res, backendLeituraRoute[1]);
    if (!backend) return;
    const parte = backendLeituraRoute[2];

    if (parte === 'status') {
      sendJson(res, 200, saudeDoBackend(backend));
      return;
    }

    if (parte === 'statuspipe') {
      const pipeline = pipelinesDoProjeto(backend.gitlabId)[0];
      if (!pipeline) {
        sendError(res, 404, 'Pipeline não encontrado');
        return;
      }
      responderPipelineEAvancar(res, pipeline, backend.status === 'DOWN');
      return;
    }

    if (parte === 'versao') {
      sendText(res, 200, versaoGitlabDe(backend));
      return;
    }

    if (parte === 'versao/validar') {
      const versaoGitlab = versaoGitlabDe(backend);
      sendJson(res, 200, {
        backendId: backend.id,
        nomeBackend: backend.nome,
        versaoEntidade: backend.versao,
        versaoGitlab,
        versoesConcordam: backend.versao === versaoGitlab,
      });
      return;
    }

    if (parte === 'db/status') {
      sendJson(res, 200, {
        backendId: backend.id,
        nomeBackend: backend.nome,
        urlConsultada: `${backend.baseUrl}/health/db`,
        status: backend.status,
        detalhes: detalhesBancoDe(backend.status),
        dataConsulta: agora(),
      });
      return;
    }

    sendJson(res, 200, {
      backendId: backend.id,
      nomeBackend: backend.nome,
      urlConsultada: `${backend.baseUrl}/v3/api-docs`,
      ...contagemApis(backend.id),
      fonte: 'OpenAPI (simulado)',
    });
    return;
  }

  if (req.method === 'POST' && backendAcaoRoute) {
    const backend = findBackend(res, backendAcaoRoute[1]);
    if (!backend) return;

    if (backendAcaoRoute[2] === 'verificar') {
      const resultado = resultadoVerificacao(backend);
      backend.status = resultado;
      backend.ultimoStatus = resultado;
      backend.dataUltimaVerificacao = agora();
      backend.detalhesErro = detalhesErroDe(resultado);
      auditoria.registrar('BACKEND', backend.id, 'VERIFICAR', `Resultado: ${resultado}`);
      sendJson(res, 200, saudeDoBackend(backend));
      return;
    }

    const ref = searchParams.get('ref') ?? 'main';
    if (ref === '') {
      sendError(res, 400, 'ref não pode ser vazio');
      return;
    }
    const pipeline = novoPipeline(pipelines, {
      projectId: backend.gitlabId,
      ref,
      nome: backend.nome,
    });
    pipelines.push(pipeline);
    auditoria.registrar(
      'BACKEND',
      backend.id,
      'EXECUTAR_PIPELINE',
      `Pipeline ${pipeline.id} na ref ${ref}`,
    );
    sendJson(res, 200, pipeline);
    return;
  }

  if (req.method === 'GET' && auditoriaRoute) {
    const ehGateway = auditoriaRoute[1] === 'gateways';
    const entidadeId = Number(auditoriaRoute[2]);
    const historico = auditoria.listar(ehGateway ? 'GATEWAY' : 'BACKEND', entidadeId);
    const existe = (ehGateway ? gateways : backends).some(({ id }) => id === entidadeId);
    if (historico.length === 0 && !existe) {
      sendError(res, 404, ehGateway ? 'Gateway não encontrado' : 'Backend não encontrado');
      return;
    }
    sendJson(res, 200, historico);
    return;
  }

  sendError(res, 404, 'Rota não encontrada');
}
createServer((req, res) => {
  handleRequest(req, res).catch((error) => {
    if (error.status) {
      sendError(res, error.status, error.message);
    } else {
      console.error(error);
      sendError(res, 500, 'Erro interno do mock');
    }
  });
}).listen(PORT, () => {
  console.log(`Mock server em http://localhost:${PORT}`);
});
