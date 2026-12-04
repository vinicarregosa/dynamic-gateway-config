export interface AuditoriaItem {
  id?: number;
  entidade?: 'GATEWAY' | 'BACKEND';
  entidadeId?: number;
  acao?: string;
  usuario?: string;
  dataHora?: string;
  detalhes?: string;
}
