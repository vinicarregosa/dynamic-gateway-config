import { StatusBackend } from '../backends/backend.model';

export interface GatewayBackendResponseDTO {
  id: number;
  descricao?: string;
  status?: StatusBackend;
  baseUrl?: string;
}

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
  backendIds?: number[];
  backends?: GatewayBackendResponseDTO[];
  plugin?: string;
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
  plugin?: string;
  configuracao?: Record<string, string>;
}

export type GatewayUpdateDTO = Partial<GatewayCreateDTO>;

export interface GatewayVersionDTO {
  gatewayId: number;
  nomeGateway?: string;
  versaoGitlab?: string;
}

export interface BackendStatusItem {
  backendId: number;
  nome?: string;
  ultimoStatus?: StatusBackend;
  dataUltimaVerificacao?: string;
}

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
