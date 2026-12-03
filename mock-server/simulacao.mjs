// Regras da simulação (status, pipelines, contagens). Tudo aqui é HIPÓTESE do mock:
// o swagger só diz o formato das respostas, não como o valor é calculado.
// São funções puras: recebem os dados por parâmetro e não mexem na memória do servidor.

// Todo timestamp do mock tem 20 caracteres (2026-12-03T10:00:00Z), porque o
// BackendUpdateDTO limita dataUltimaVerificacao a 20. toISOString() sozinho tem 24 (com milissegundos).
export function agora() {
    return new Date().toISOString().slice(0, 19) + 'Z';
}

// Resume o status de uma lista de backends (cada item é UP, DOWN, DEGRADED ou UNKNOWN).
export function statusAgregado(statuses) {
    if (statuses.every((status) => status === 'UNKNOWN')) return 'UNKNOWN'; // inclui a lista vazia
    if (statuses.every((status) => status === 'UP')) return 'UP';
    if (statuses.every((status) => status === 'DOWN')) return 'DOWN';
    return 'DEGRADED'; // qualquer mistura, ou todos DEGRADED
}

// Resultado do "verificar": o backend mantém o status que tem. Só o UNKNOWN é resolvido
// olhando a URL de health: http:// ou https:// vira UP, qualquer outra coisa vira DOWN.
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

// Contagem de endpoints de um backend: um número calculado a partir do id, só para variar entre backends.
export function contagemApis(backendId) {
    const totalEndpoints = 2 + 3 * backendId;
    return { totalEndpoints, totalOperacoes: 2 * totalEndpoints };
}

// Cria um pipeline "created". `existentes` é a lista atual de pipelines, para calcular os ids:
// `id` é sequencial em todos os projetos e `iid` é sequencial dentro do projeto.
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
        sha: id.toString(16).padStart(40, '0'), // o id em hexadecimal, com zeros à esquerda até 40 caracteres
        name: `Deploy ${nome}`,
        webUrl: `https://gitlab.exemplo.local/projeto/${projectId}/-/pipelines/${id}`,
        createdAt: dataHora,
        updatedAt: dataHora,
    };
}

// Devolve o pipeline um passo à frente: created -> running -> success.
// O último passo é failed quando `backendDown` é true (o backend do projeto está DOWN).
// success e failed são finais: devolve o mesmo pipeline, sem mudar nem o updatedAt.
export function avancarPipeline(pipeline, backendDown) {
    if (pipeline.status === 'created') {
        return { ...pipeline, status: 'running', updatedAt: agora() };
    }
    if (pipeline.status === 'running') {
        return { ...pipeline, status: backendDown ? 'failed' : 'success', updatedAt: agora() };
    }
    return pipeline;
}
