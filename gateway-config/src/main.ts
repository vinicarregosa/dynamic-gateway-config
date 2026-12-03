import { createCustomElement } from '@angular/elements';
import { createApplication } from '@angular/platform-browser';

import { API_URL } from './app/api-url';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { AppConfig, loadConfig } from './app/config';


const TAG_NAME = 'gateway-config';

async function defineElement(): Promise<void> {
  if(customElements.get(TAG_NAME)) {
    return;
  }

  // Sem config.json válido não há endereço da API: não registra a tag.
  let config: AppConfig;
  try {
    config = await loadConfig();
  } catch (error) {
    console.error(`[${TAG_NAME}] Não foi possível carregar o config.json (ao lado do main.js). A tag não foi registrada.`, error);
    return;
  }

  const app = await createApplication({
    ...appConfig,
    providers: [...appConfig.providers, { provide: API_URL, useValue: config.apiUrl }],
  });
  const element = createCustomElement(App, {injector: app.injector});
  customElements.define(TAG_NAME, element);
}

defineElement().catch((error) => console.error(error));
