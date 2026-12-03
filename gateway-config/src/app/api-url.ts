import { InjectionToken } from '@angular/core';

// Endereço da API. O valor real vem do config.json, lido no main.ts.
// Este valor padrão serve só aos testes, que não passam pelo main.ts.
export const API_URL = new InjectionToken<string>('API_URL', {
  providedIn: 'root',
  factory: () => 'http://localhost:3001',
});
