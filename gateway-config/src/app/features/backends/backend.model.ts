export type StatusBackend = 'UP' | 'DOWN' | 'DEGRADED' | 'UNKNOWN';
export type AmbienteBackend = 'DEV' | 'HML' | 'PRD';

export interface BackendResponseDTO {
  id: number;
  nome: string;
  descricao?: string;
  versao?: string;
  gitlabId?: number;
  status?: StatusBackend;
  ultimoStatus?: StatusBackend;
  ambiente?: AmbienteBackend;
  responsavel?: string;
  baseUrl?: string;
  urlRepo?: string;
  urlDocumentacao?: string;
  urlLogs?: string;
  urlHealthCheck?: string;
  apiNumero?: string;
  stack?: string[];
  techTags?: string[];
  detalhesErro?: string;
  dataUltimaVerificacao?: string;
  gatewayId?: number;
}

export interface BackendCreateDTO {
  nome: string;
  descricao: string;
  versao: string;
  gitlabId: number;
  status: StatusBackend;
  ultimoStatus?: StatusBackend;
  ambiente: AmbienteBackend;
  responsavel: string;
  baseUrl: string;
  urlRepo: string;
  urlDocumentacao: string;
  urlLogs: string;
  urlHealthCheck: string;
  apiNumero: string;
  stack: string[];
  techTags: string[];
  detalhesErro?: string;
  dataUltimaVerificacao?: string;
}

export type BackendUpdateDTO = Partial<BackendCreateDTO>;

export interface BackendHealthStatusDTO {
  id: number;
  nome?: string;
  urlHealthCheck?: string;
  ultimoStatus?: StatusBackend;
  dataUltimaVerificacao?: string;
  detalhesErro?: string;
}

export interface BackendVersionValidationDTO {
  backendId: number;
  nomeBackend?: string;
  versaoEntidade?: string;
  versaoGitlab?: string;
  versoesConcordam?: boolean;
}

export interface BackendDbStatusDTO {
  backendId: number;
  nomeBackend?: string;
  urlConsultada?: string;
  status?: StatusBackend;
  detalhes?: string;
  dataConsulta?: string;
}

export interface BackendApiCountDTO {
  backendId: number;
  nomeBackend?: string;
  urlConsultada?: string;
  totalEndpoints?: number;
  totalOperacoes?: number;
  fonte?: string;
}

export interface PageBackendResponseDTO {
  content: BackendResponseDTO[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
  empty: boolean;
  numberOfElements: number;
}
