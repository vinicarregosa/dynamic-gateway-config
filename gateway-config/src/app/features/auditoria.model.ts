// Item do histórico de auditoria.
// HIPÓTESE (não existe no swagger): lá cada item é um objeto livre. Este formato é o que o mock
// devolve; a API real pode devolver outros campos. Por isso nenhum campo é obrigatório na leitura.
export interface AuditoriaItem {
  id?: number;
  entidade?: 'GATEWAY' | 'BACKEND';
  entidadeId?: number;
  acao?: string;
  usuario?: string;
  dataHora?: string;
  detalhes?: string;
}
