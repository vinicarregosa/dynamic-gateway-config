// Validação do corpo de POST/PUT em /v1/gateways.
// É uma função pura: recebe tudo por parâmetro, não lê arquivo e não mexe na memória do servidor.

// Restrições copiadas do swagger (GatewayCreateDTO e GatewayUpdateDTO).
const TAMANHO_MAXIMO = {
    nome: 100,
    contextPath: 150,
    host: 150,
    descricao: 255,
    urlMetricas: 255,
    urlExterna: 255,
    urlInterna: 255,
};
const REGEX_IP = /^((25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)(\.|$)){4}$/;
const OBRIGATORIOS_NO_POST = ['nome', 'contextPath', 'backendIds'];

// Só estes campos do corpo são aproveitados. O resto (id, backends...) é ignorado.
const CAMPOS_CONHECIDOS = [
    'nome', 'enderecoIp', 'ativo', 'contextPath', 'gitlabId', 'tags', 'porta',
    'tentativasRetentativa', 'backendIds', 'host', 'descricao',
    'urlMetricas', 'urlExterna', 'urlInterna', 'rateLimit',
];

function ehObjeto(valor) {
    return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function ehInteiroEntre(valor, minimo, maximo) {
    return Number.isInteger(valor) && valor >= minimo && valor <= maximo;
}

// Valida os campos que existem no swagger. `gateway` só tem os campos que vieram no corpo.
function validarCamposComuns(gateway, ehPost, erros) {
    if (ehPost) {
        for (const campo of OBRIGATORIOS_NO_POST) {
            if (gateway[campo] === undefined) {
                erros.push({ campo, mensagem: 'Campo obrigatório' });
            }
        }
    }

    for (const [campo, maximo] of Object.entries(TAMANHO_MAXIMO)) {
        const valor = gateway[campo];
        if (valor === undefined) continue;
        if (typeof valor !== 'string') {
            erros.push({ campo, mensagem: 'Deve ser texto' });
        } else if (valor.length > maximo) {
            erros.push({ campo, mensagem: `Deve ter no máximo ${maximo} caracteres` });
        }
    }

    if (gateway.enderecoIp !== undefined
        && !(typeof gateway.enderecoIp === 'string' && REGEX_IP.test(gateway.enderecoIp))) {
        erros.push({ campo: 'enderecoIp', mensagem: 'Deve ser um endereço IPv4 válido' });
    }

    if (gateway.porta !== undefined
        && !(typeof gateway.porta === 'string' && gateway.porta.length === 4)) {
        erros.push({ campo: 'porta', mensagem: 'Deve ser um texto com exatamente 4 caracteres' });
    }

    if (gateway.ativo !== undefined && typeof gateway.ativo !== 'boolean') {
        erros.push({ campo: 'ativo', mensagem: 'Deve ser verdadeiro ou falso' });
    }

    if (gateway.gitlabId !== undefined && !Number.isInteger(gateway.gitlabId)) {
        erros.push({ campo: 'gitlabId', mensagem: 'Deve ser um número inteiro' });
    }

    if (gateway.tags !== undefined
        && !(Array.isArray(gateway.tags)
            && gateway.tags.every((tag) => typeof tag === 'string' && tag.length <= 100))) {
        erros.push({ campo: 'tags', mensagem: 'Deve ser uma lista de textos com até 100 caracteres' });
    }

    if (gateway.tentativasRetentativa !== undefined
        && !ehInteiroEntre(gateway.tentativasRetentativa, 0, 10)) {
        erros.push({ campo: 'tentativasRetentativa', mensagem: 'Deve ser um inteiro entre 0 e 10' });
    }

    if (gateway.rateLimit !== undefined && !ehInteiroEntre(gateway.rateLimit, 1, 10000)) {
        erros.push({ campo: 'rateLimit', mensagem: 'Deve ser um inteiro entre 1 e 10000' });
    }

    if (gateway.backendIds !== undefined
        && !(Array.isArray(gateway.backendIds) && gateway.backendIds.every(Number.isInteger))) {
        erros.push({ campo: 'backendIds', mensagem: 'Deve ser uma lista de números inteiros' });
    }
}

// Devolve a mensagem de erro do plugin, ou null se estiver tudo certo.
function erroDoPlugin(plugin, plugins, atual) {
    if (typeof plugin !== 'string') return 'Deve ser texto';
    if (!plugins.some(({ id }) => id === plugin)) return `Plugin "${plugin}" não existe`;
    // No PUT, trocar de provedor (ou atribuir um a quem não tinha) está fora de escopo.
    if (atual !== undefined && plugin !== atual.plugin) {
        return atual.plugin === undefined
            ? 'Este gateway não tem provedor; atribuir um provedor depois do cadastro não é suportado'
            : 'Não é possível trocar o plugin de um gateway existente';
    }
    return null;
}

function urlValida(texto) {
    if (texto === '') return true; // vazio é aceito: o atributo é opcional
    try {
        const { protocol } = new URL(texto);
        return protocol === 'http:' || protocol === 'https:';
    } catch {
        return false; // new URL() lança erro quando o texto não é uma URL
    }
}

// Devolve a mensagem de erro do valor de um atributo, ou null se for válido.
function erroDoValor(atributo, valor) {
    if (typeof valor !== 'string') return 'Deve ser texto';
    if (atributo.type === 'url' && !urlValida(valor)) {
        return 'Deve ser vazio ou uma URL http/https válida';
    }
    if (atributo.type === 'select' && !atributo.values.includes(valor)) {
        return `Deve ser um destes valores: ${atributo.values.join(', ')}`;
    }
    // Tipo desconhecido: basta ser texto (já conferido acima).
    return null;
}

// Confere a configuração contra os atributos do plugin e devolve a configuração completa.
function validarConfiguracao(configuracao, atributos, erros) {
    const nomesDeclarados = atributos.map(({ name }) => name);

    for (const chave of Object.keys(configuracao)) {
        if (!nomesDeclarados.includes(chave)) {
            erros.push({ campo: `configuracao.${chave}`, mensagem: 'Atributo não declarado para este plugin' });
        }
    }

    const completa = {};
    for (const atributo of atributos) {
        const valor = configuracao[atributo.name];
        if (valor === undefined) {
            // Não existe "required" no contrato: o que faltar recebe o default.
            completa[atributo.name] = atributo.default;
            continue;
        }
        const mensagem = erroDoValor(atributo, valor);
        if (mensagem) {
            erros.push({ campo: `configuracao.${atributo.name}`, mensagem });
        }
        completa[atributo.name] = valor;
    }
    return completa;
}

// `atual` é o gateway guardado: se vier, a chamada é um PUT; se não, é um POST.
// Retorna { erros, gateway }. Lista de erros vazia = válido, e `gateway` traz o objeto normalizado.
export function validarGateway(corpo, plugins, atributosPorPlugin, atual) {
    if (!ehObjeto(corpo)) {
        return { erros: [{ campo: 'corpo', mensagem: 'Envie um objeto JSON' }], gateway: null };
    }

    const erros = [];
    const ehPost = atual === undefined;

    const gateway = {};
    for (const campo of CAMPOS_CONHECIDOS) {
        if (corpo[campo] !== undefined) gateway[campo] = corpo[campo];
    }
    validarCamposComuns(gateway, ehPost, erros);

    // plugin e configuracao são opcionais (hipótese a validar com a equipe da API).
    const mensagemPlugin = corpo.plugin === undefined ? null : erroDoPlugin(corpo.plugin, plugins, atual);
    if (mensagemPlugin) {
        erros.push({ campo: 'plugin', mensagem: mensagemPlugin });
    } else {
        if (corpo.plugin !== undefined) gateway.plugin = corpo.plugin;

        // No PUT sem plugin no corpo, vale o plugin que já estava guardado.
        const plugin = gateway.plugin ?? atual?.plugin;

        if (corpo.configuracao !== undefined && !ehObjeto(corpo.configuracao)) {
            erros.push({ campo: 'configuracao', mensagem: 'Deve ser um objeto' });
        } else if (corpo.configuracao !== undefined && plugin === undefined) {
            erros.push({ campo: 'configuracao', mensagem: 'Informe o plugin para enviar a configuração' });
        } else if (plugin !== undefined && (corpo.configuracao !== undefined || ehPost)) {
            // No POST com plugin e sem configuracao, tudo recebe o default.
            // No PUT sem configuracao, nada muda; com configuracao, ela substitui o bloco inteiro.
            const atributos = atributosPorPlugin[plugin]?.attributes ?? [];
            gateway.configuracao = validarConfiguracao(corpo.configuracao ?? {}, atributos, erros);
        }
    }

    return { erros, gateway: erros.length === 0 ? gateway : null };
}
