// Histórico de mudanças (auditoria) guardado em memória.
// O swagger só diz que a resposta é uma lista de objetos livres: o formato dos itens é HIPÓTESE do mock.
import { agora } from './simulacao.mjs';

// Ator fixo de todos os registros: o mock não tem login (Keycloak está fora do escopo da POC).
export const USUARIO = 'poc-mock';

// Cada chamada cria um histórico novo e vazio (por isso os testes não dependem uns dos outros).
export function criarAuditoria() {
    const registros = []; // o mais recente fica na posição 0
    let proximoId = 1;

    // `entidade` é 'GATEWAY' ou 'BACKEND'; `acao` é CRIAR, ATUALIZAR, EXCLUIR etc.
    function registrar(entidade, entidadeId, acao, detalhes = '') {
        const registro = {
            id: proximoId++,
            entidade,
            entidadeId,
            acao,
            usuario: USUARIO,
            dataHora: agora(),
            detalhes,
        };
        registros.unshift(registro); // unshift põe no começo: a ordem não depende de a data repetir no mesmo segundo
        return registro;
    }

    // Histórico de uma entidade, do mais recente para o mais antigo. Sem registro devolve [].
    function listar(entidade, entidadeId) {
        return registros.filter((registro) => registro.entidade === entidade && registro.entidadeId === entidadeId);
    }

    return { registrar, listar };
}
