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
