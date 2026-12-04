export function agora() {
  return new Date().toISOString().slice(0, 19) + 'Z';
}

export function statusAgregado(statuses) {
  if (statuses.every((status) => status === 'UNKNOWN')) return 'UNKNOWN';
  if (statuses.every((status) => status === 'UP')) return 'UP';
  if (statuses.every((status) => status === 'DOWN')) return 'DOWN';
  return 'DEGRADED';
}

export function resultadoVerificacao(backend) {
  if (backend.status !== 'UNKNOWN') return backend.status;
  const url = backend.urlHealthCheck ?? '';
  return url.startsWith('http://') || url.startsWith('https://') ? 'UP' : 'DOWN';
}

export function detalhesErroDe(status) {
  if (status === 'DOWN') return 'Falha simulada: servidor fora do ar';
  if (status === 'DEGRADED') return 'Resposta lenta simulada';
  return '';
}

export function detalhesBancoDe(status) {
  if (status === 'UP') return 'Banco de dados respondendo (simulado)';
  if (status === 'DOWN') return 'Banco de dados fora do ar (simulado)';
  if (status === 'DEGRADED') return 'Banco de dados com resposta lenta (simulada)';
  return 'Estado do banco de dados desconhecido (simulado)';
}

export function contagemApis(backendId) {
  const totalEndpoints = 2 + 3 * backendId;
  return { totalEndpoints, totalOperacoes: 2 * totalEndpoints };
}

export function novoPipeline(existentes, { projectId, ref, nome }) {
  const id = Math.max(0, ...existentes.map((pipeline) => pipeline.id)) + 1;
  const doProjeto = existentes.filter((pipeline) => pipeline.projectId === projectId);
  const iid = Math.max(0, ...doProjeto.map((pipeline) => pipeline.iid)) + 1;
  const dataHora = agora();
  return {
    id,
    iid,
    projectId,
    status: 'created',
    source: 'api',
    ref,
    sha: id.toString(16).padStart(40, '0'),
    name: `Deploy ${nome}`,
    webUrl: `https://gitlab.exemplo.local/projeto/${projectId}/-/pipelines/${id}`,
    createdAt: dataHora,
    updatedAt: dataHora,
  };
}

export function avancarPipeline(pipeline, backendDown) {
  if (pipeline.status === 'created') {
    return { ...pipeline, status: 'running', updatedAt: agora() };
  }
  if (pipeline.status === 'running') {
    return { ...pipeline, status: backendDown ? 'failed' : 'success', updatedAt: agora() };
  }
  return pipeline;
}
