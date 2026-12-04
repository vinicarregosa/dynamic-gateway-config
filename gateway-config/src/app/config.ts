export interface AppConfig {
  apiUrl: string;
}

export async function loadConfig(): Promise<AppConfig> {
  const response = await fetch(new URL('config.json', import.meta.url), { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const config = await response.json();
  const apiUrl: unknown = config?.apiUrl;
  if (typeof apiUrl !== 'string' || apiUrl === '') {
    throw new Error('o campo "apiUrl" está ausente ou vazio');
  }

  let protocolo: string;
  try {
    protocolo = new URL(apiUrl).protocol;
  } catch {
    throw new Error('o campo "apiUrl" não é um endereço válido');
  }
  if (protocolo !== 'http:' && protocolo !== 'https:') {
    throw new Error('o campo "apiUrl" deve começar com http:// ou https://');
  }

  return { apiUrl: apiUrl.replace(/\/+$/, '') };
}
