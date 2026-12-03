// Modelos do gateway, fiéis ao swagger do mentor (swagger_gateway.json).

import { StatusBackend } from '../backends/backend.model';

// Resumo do backend que vem dentro do gateway (GatewayBackendResponseDTO).
export interface GatewayBackendResponseDTO {
  id: number;
  descricao?: string;
  status?: StatusBackend;
  baseUrl?: string;
}

// O swagger não marca nenhum campo da resposta como obrigatório.
// Aqui só `id` e `nome` são obrigatórios; os demais podem faltar.
export interface GatewayResponseDTO {
  id: number;
  nome: string;
  enderecoIp?: string;
  ativo?: boolean;
  contextPath?: string;
  gitlabId?: number;
  tags?: string[];
  porta?: string;
  tentativasRetentativa?: number;
  host?: string;
  descricao?: string;
  urlMetricas?: string;
  urlExterna?: string;
  urlInterna?: string;
  rateLimit?: number;
  // O swagger não traz `backendIds` na resposta (só `backends`); o mock devolve os dois.
  // O formulário de edição usa `backendIds` se existir e, senão, os ids de `backends`.
  backendIds?: number[];
  backends?: GatewayBackendResponseDTO[];
  // HIPÓTESE (não existe no swagger): validar com a equipe da API.
  plugin?: string;
  // HIPÓTESE (não existe no swagger): validar com a equipe da API.
  configuracao?: Record<string, string>;
}

export interface GatewayCreateDTO {
  nome: string;
  contextPath: string;
  backendIds: number[];
  enderecoIp?: string;
  ativo?: boolean;
  gitlabId?: number;
  tags?: string[];
  porta?: string;
  tentativasRetentativa?: number;
  host?: string;
  descricao?: string;
  urlMetricas?: string;
  urlExterna?: string;
  urlInterna?: string;
  rateLimit?: number;
  // HIPÓTESE (não existe no swagger): validar com a equipe da API.
  plugin?: string;
  // HIPÓTESE (não existe no swagger): validar com a equipe da API.
  configuracao?: Record<string, string>;
}

// No swagger todos os campos do update são opcionais.
// Trocar `plugin` num gateway existente é recusado pelo mock (fora de escopo).
export type GatewayUpdateDTO = Partial<GatewayCreateDTO>;

// Respostas dos indicadores do gateway. Nenhum campo é obrigatório no swagger:
// aqui só o id do gateway é obrigatório.
export interface GatewayVersionDTO {
  gatewayId: number;
  nomeGateway?: string;
  versaoGitlab?: string;
}

// Um backend dentro do status do gateway (BackendStatusItem).
export interface BackendStatusItem {
  backendId: number;
  nome?: string;
  ultimoStatus?: StatusBackend;
  dataUltimaVerificacao?: string;
}

// O swagger não tem contador de DEGRADED: totalUp + totalDown + totalUnknown pode ser menor
// que totalBackends.
export interface GatewayHealthStatusDTO {
  gatewayId: number;
  nomeGateway?: string;
  ativo?: boolean;
  statusAgregado?: StatusBackend;
  totalBackends?: number;
  totalUp?: number;
  totalDown?: number;
  totalUnknown?: number;
  backends?: BackendStatusItem[];
}

export interface GatewayEndpointCountDTO {
  gatewayId: number;
  nomeGateway?: string;
  totalBackends?: number;
  fonte?: string;
}
