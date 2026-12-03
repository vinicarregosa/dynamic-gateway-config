import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API_URL } from '../../api-url';
import { GitLabPipelineDTO } from '../pipeline.model';
import {
  AmbienteBackend,
  BackendApiCountDTO,
  BackendCreateDTO,
  BackendDbStatusDTO,
  BackendHealthStatusDTO,
  BackendResponseDTO,
  BackendUpdateDTO,
  BackendVersionValidationDTO,
  PageBackendResponseDTO,
  StatusBackend,
} from './backend.model';

// Parâmetros de GET /v1/backends. O que não for informado não vai na URL.
export interface FiltrosBackend {
  page?: number;
  size?: number;
  ambiente?: AmbienteBackend;
  status?: StatusBackend;
}

@Injectable({ providedIn: 'root' })
export class BackendService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  listar(filtros: FiltrosBackend = {}): Observable<PageBackendResponseDTO> {
    let params = new HttpParams();

    if (filtros.page !== undefined) {
      params = params.set('page', filtros.page);
    }
    if (filtros.size !== undefined) {
      params = params.set('size', filtros.size);
    }
    if (filtros.ambiente !== undefined) {
      params = params.set('ambiente', filtros.ambiente);
    }
    if (filtros.status !== undefined) {
      params = params.set('status', filtros.status);
    }

    return this.http.get<PageBackendResponseDTO>(`${this.apiUrl}/v1/backends`, { params });
  }

  buscarPorId(id: number): Observable<BackendResponseDTO> {
    return this.http.get<BackendResponseDTO>(`${this.apiUrl}/v1/backends/${id}`);
  }

  criar(backend: BackendCreateDTO): Observable<BackendResponseDTO> {
    return this.http.post<BackendResponseDTO>(`${this.apiUrl}/v1/backends`, backend);
  }

  atualizar(id: number, backend: BackendUpdateDTO): Observable<BackendResponseDTO> {
    return this.http.put<BackendResponseDTO>(`${this.apiUrl}/v1/backends/${id}`, backend);
  }

  // A API responde 200 com corpo vazio, e o HttpClient entrega null nesse caso.
  deletar(id: number): Observable<null> {
    return this.http.delete<null>(`${this.apiUrl}/v1/backends/${id}`);
  }

  // POST: grava o resultado da verificação no backend (por isso não é um GET).
  verificar(id: number): Observable<BackendHealthStatusDTO> {
    return this.http.post<BackendHealthStatusDTO>(
      `${this.apiUrl}/v1/backends/${id}/verificar`,
      null,
    );
  }

  // Só lê o último status guardado, sem verificar de novo.
  status(id: number): Observable<BackendHealthStatusDTO> {
    return this.http.get<BackendHealthStatusDTO>(`${this.apiUrl}/v1/backends/${id}/status`);
  }

  // Sem `ref` a API usa "main"; por isso ele só vai na URL se for informado.
  executarPipeline(id: number, ref?: string): Observable<GitLabPipelineDTO> {
    let params = new HttpParams();
    if (ref !== undefined) {
      params = params.set('ref', ref);
    }
    return this.http.post<GitLabPipelineDTO>(`${this.apiUrl}/v1/backends/${id}/runpipe`, null, {
      params,
    });
  }

  statusPipe(id: number): Observable<GitLabPipelineDTO> {
    return this.http.get<GitLabPipelineDTO>(`${this.apiUrl}/v1/backends/${id}/statuspipe`);
  }

  // O swagger define a resposta como `string` pura (texto, não JSON): por isso responseType 'text'.
  versao(id: number): Observable<string> {
    return this.http.get(`${this.apiUrl}/v1/backends/${id}/versao`, { responseType: 'text' });
  }

  validarVersao(id: number): Observable<BackendVersionValidationDTO> {
    return this.http.get<BackendVersionValidationDTO>(
      `${this.apiUrl}/v1/backends/${id}/versao/validar`,
    );
  }

  statusDb(id: number): Observable<BackendDbStatusDTO> {
    return this.http.get<BackendDbStatusDTO>(`${this.apiUrl}/v1/backends/${id}/db/status`);
  }

  contagemApis(id: number): Observable<BackendApiCountDTO> {
    return this.http.get<BackendApiCountDTO>(`${this.apiUrl}/v1/backends/${id}/apis/contagem`);
  }
}
