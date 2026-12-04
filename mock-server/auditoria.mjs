import { agora } from './simulacao.mjs';

export const USUARIO = 'poc-mock';

export function criarAuditoria() {
  const registros = [];
  let proximoId = 1;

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
    registros.unshift(registro);
    return registro;
  }

  function listar(entidade, entidadeId) {
    return registros.filter(
      (registro) => registro.entidade === entidade && registro.entidadeId === entidadeId,
    );
  }

  return { registrar, listar };
}
