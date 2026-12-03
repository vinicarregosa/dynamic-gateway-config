// Modelos do backend, fiéis ao swagger do mentor (swagger_gateway.json).
// Atenção ao nome: o campo é `apiNumero` (português), nunca `apiNumber`.

export type StatusBackend = 'UP' | 'DOWN' | 'DEGRADED' | 'UNKNOWN';
export type AmbienteBackend = 'DEV' | 'HML' | 'PRD';

// O swagger não marca nenhum campo da resposta como obrigatório.
// Aqui só `id` e `nome` são obrigatórios; os demais podem faltar.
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

// Corpo do PUT /v1/backends/{id}: no swagger todos os campos são opcionais.
export type BackendUpdateDTO = Partial<BackendCreateDTO>;

// Respostas dos indicadores do backend. Nenhum campo é obrigatório no swagger:
// aqui só o id do backend é obrigatório.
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

// Página devolvida por GET /v1/backends. Os campos `sort` e `pageable`
// do swagger não são usados pela tela, então ficam de fora.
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
