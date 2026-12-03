// Validação do corpo de POST/PUT em /v1/backends.
// É uma função pura, no mesmo estilo de validacao.mjs: recebe tudo por parâmetro e não mexe na memória do servidor.

// Restrições copiadas do swagger (BackendCreateDTO e BackendUpdateDTO).
const TAMANHO_MAXIMO = {
    nome: 100,
    descricao: 255,
    versao: 20,
    responsavel: 20,
    baseUrl: 255,
    urlRepo: 255,
    urlDocumentacao: 255,
    urlLogs: 255,
    urlHealthCheck: 255,
};

// Campos de texto. `apiNumero`, `detalhesErro` e `dataUltimaVerificacao` não têm limite no BackendCreateDTO.
const CAMPOS_TEXTO = [
    'nome', 'descricao', 'versao', 'responsavel', 'baseUrl', 'urlRepo', 'urlDocumentacao',
    'urlLogs', 'urlHealthCheck', 'apiNumero', 'detalhesErro', 'dataUltimaVerificacao',
];

const STATUS = ['UP', 'DOWN', 'DEGRADED', 'UNKNOWN'];
const VALORES_ACEITOS = {
    status: STATUS,
    ultimoStatus: STATUS,
    ambiente: ['DEV', 'HML', 'PRD'],
};

// Só no POST. Basta o campo existir: "" é aceito, porque o swagger usa minLength 0.
const OBRIGATORIOS_NO_POST = [
    'nome', 'descricao', 'versao', 'gitlabId', 'status', 'ambiente', 'responsavel', 'baseUrl',
    'urlRepo', 'urlDocumentacao', 'urlLogs', 'urlHealthCheck', 'apiNumero', 'stack', 'techTags',
];

// Só estes campos do corpo são aproveitados. O resto (id, gatewayId...) é ignorado.
const CAMPOS_CONHECIDOS = [
    'nome', 'descricao', 'versao', 'gitlabId', 'status', 'ultimoStatus', 'ambiente', 'responsavel',
    'baseUrl', 'urlRepo', 'urlDocumentacao', 'urlLogs', 'urlHealthCheck', 'apiNumero',
    'stack', 'techTags', 'detalhesErro', 'dataUltimaVerificacao',
];

function ehObjeto(valor) {
    return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function ehListaDeTextos(valor) {
    return Array.isArray(valor) && valor.every((item) => typeof item === 'string');
}

// `atual` é o backend guardado: se vier, a chamada é um PUT; se não, é um POST.
// Retorna { erros, backend }. Lista de erros vazia = válido, e `backend` traz só os campos enviados.
export function validarBackend(corpo, atual) {
    if (!ehObjeto(corpo)) {
        return { erros: [{ campo: 'corpo', mensagem: 'Envie um objeto JSON' }], backend: null };
    }

    const erros = [];
    const ehPost = atual === undefined;

    const backend = {};
    for (const campo of CAMPOS_CONHECIDOS) {
        if (corpo[campo] !== undefined) backend[campo] = corpo[campo];
    }

    if (ehPost) {
        for (const campo of OBRIGATORIOS_NO_POST) {
            if (backend[campo] === undefined) {
                erros.push({ campo, mensagem: 'Campo obrigatório' });
            }
        }
    }

    // O limite de 20 caracteres de dataUltimaVerificacao existe só no BackendUpdateDTO (PUT).
    const maximos = ehPost ? TAMANHO_MAXIMO : { ...TAMANHO_MAXIMO, dataUltimaVerificacao: 20 };
    for (const campo of CAMPOS_TEXTO) {
        const valor = backend[campo];
        if (valor === undefined) continue;
        if (typeof valor !== 'string') {
            erros.push({ campo, mensagem: 'Deve ser texto' });
        } else if (maximos[campo] !== undefined && valor.length > maximos[campo]) {
            erros.push({ campo, mensagem: `Deve ter no máximo ${maximos[campo]} caracteres` });
        }
    }

    for (const [campo, valores] of Object.entries(VALORES_ACEITOS)) {
        if (backend[campo] !== undefined && !valores.includes(backend[campo])) {
            erros.push({ campo, mensagem: `Deve ser um destes valores: ${valores.join(', ')}` });
        }
    }

    if (backend.gitlabId !== undefined && !Number.isInteger(backend.gitlabId)) {
        erros.push({ campo: 'gitlabId', mensagem: 'Deve ser um número inteiro' });
    }

    for (const campo of ['stack', 'techTags']) {
        if (backend[campo] !== undefined && !ehListaDeTextos(backend[campo])) {
            erros.push({ campo, mensagem: 'Deve ser uma lista de textos' });
        }
    }

    return { erros, backend: erros.length === 0 ? backend : null };
}
