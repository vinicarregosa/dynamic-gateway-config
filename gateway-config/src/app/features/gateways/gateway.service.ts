import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API_URL } from '../../api-url';
import { GitLabPipelineDTO } from '../pipeline.model';
import {
  GatewayCreateDTO,
  GatewayEndpointCountDTO,
  GatewayHealthStatusDTO,
  GatewayResponseDTO,
  GatewayUpdateDTO,
  GatewayVersionDTO,
} from './gateway.model';

@Injectable({ providedIn: 'root' })
export class GatewayService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  listar(): Observable<GatewayResponseDTO[]> {
    return this.http.get<GatewayResponseDTO[]>(`${this.apiUrl}/v1/gateways`);
  }

  buscarPorId(id: number): Observable<GatewayResponseDTO> {
    return this.http.get<GatewayResponseDTO>(`${this.apiUrl}/v1/gateways/${id}`);
  }

  criar(gateway: GatewayCreateDTO): Observable<GatewayResponseDTO> {
    return this.http.post<GatewayResponseDTO>(`${this.apiUrl}/v1/gateways`, gateway);
  }

  atualizar(id: number, gateway: GatewayUpdateDTO): Observable<GatewayResponseDTO> {
    return this.http.put<GatewayResponseDTO>(`${this.apiUrl}/v1/gateways/${id}`, gateway);
  }

  deletar(id: number): Observable<null> {
    return this.http.delete<null>(`${this.apiUrl}/v1/gateways/${id}`);
  }

  ativar(id: number): Observable<GatewayResponseDTO> {
    return this.http.patch<GatewayResponseDTO>(`${this.apiUrl}/v1/gateways/${id}/ativar`, null);
  }

  desativar(id: number): Observable<GatewayResponseDTO> {
    return this.http.patch<GatewayResponseDTO>(`${this.apiUrl}/v1/gateways/${id}/desativar`, null);
  }

  versao(id: number): Observable<GatewayVersionDTO> {
    return this.http.get<GatewayVersionDTO>(`${this.apiUrl}/v1/gateways/${id}/versao`);
  }

  status(id: number): Observable<GatewayHealthStatusDTO> {
    return this.http.get<GatewayHealthStatusDTO>(`${this.apiUrl}/v1/gateways/${id}/status`);
  }

  pipelines(id: number): Observable<GitLabPipelineDTO[]> {
    return this.http.get<GitLabPipelineDTO[]>(`${this.apiUrl}/v1/gateways/${id}/pipelines`);
  }

  statusPipeline(id: number, pipelineId?: number): Observable<GitLabPipelineDTO> {
    let params = new HttpParams();
    if (pipelineId !== undefined) {
      params = params.set('pipelineId', pipelineId);
    }
    return this.http.get<GitLabPipelineDTO>(`${this.apiUrl}/v1/gateways/${id}/pipeline/status`, {
      params,
    });
  }

  contagemEndpoints(id: number): Observable<GatewayEndpointCountDTO> {
    return this.http.get<GatewayEndpointCountDTO>(
      `${this.apiUrl}/v1/gateways/${id}/endpoints/contagem`,
    );
  }
}
