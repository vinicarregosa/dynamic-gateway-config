export interface AppConfig {
  apiUrl: string;
}

// Lê o config.json que fica ao lado do main.js.
// new URL(..., import.meta.url) resolve contra o endereço deste script (:4202),
// e não contra o da página que o carregou (o Portal, em :3000).
// `no-cache` faz o navegador conferir com o servidor, para não usar um config.json velho.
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

  // `new URL` lança erro se o texto não for um endereço; depois só aceitamos http e https.
  let protocolo: string;
  try {
    protocolo = new URL(apiUrl).protocol;
  } catch {
    throw new Error('o campo "apiUrl" não é um endereço válido');
  }
  if (protocolo !== 'http:' && protocolo !== 'https:') {
    throw new Error('o campo "apiUrl" deve começar com http:// ou https://');
  }

  // Os serviços montam `${apiUrl}/v1/...`: uma barra no final geraria "//" no caminho.
  return { apiUrl: apiUrl.replace(/\/+$/, '') };
}
