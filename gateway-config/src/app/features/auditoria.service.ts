import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API_URL } from '../api-url';
import { AuditoriaItem } from './auditoria.model';

@Injectable({ providedIn: 'root' })
export class AuditoriaService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  doGateway(id: number): Observable<AuditoriaItem[]> {
    return this.http.get<AuditoriaItem[]>(`${this.apiUrl}/v1/auditoria/gateways/${id}`);
  }

  doBackend(id: number): Observable<AuditoriaItem[]> {
    return this.http.get<AuditoriaItem[]>(`${this.apiUrl}/v1/auditoria/backends/${id}`);
  }
}
