// Pipeline do GitLab (GitLabPipelineDTO do swagger). Usado por gateways e backends.
// O swagger não marca nenhum campo como obrigatório: aqui só `id` é obrigatório.
// `status` é texto livre no swagger. O mock usa created, running, success e failed (HIPÓTESE).
export interface GitLabPipelineDTO {
  id: number;
  iid?: number;
  projectId?: number;
  status?: string;
  source?: string;
  ref?: string;
  sha?: string;
  name?: string;
  webUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}
