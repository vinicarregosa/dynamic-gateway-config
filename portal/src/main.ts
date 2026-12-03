import { aguardarElemento } from './aguardar-elemento';

interface Microfrontend {
  tag: string;
  title: string;
  url: string;
}

const nav = document.querySelector<HTMLElement>('#nav')!;
const outlet = document.querySelector<HTMLElement>('#outlet')!;

function mostrarMensagem(text: string): void {
  const message = document.createElement('p');
  message.className = 'portal-message';
  message.setAttribute('role', 'alert');
  message.textContent = text;
  outlet.replaceChildren(message);
}

function carregarScript(entry: Microfrontend): Promise<void> {
  return new Promise((resolve, reject) => {
    if (customElements.get(entry.tag)) {
      resolve();
      return;
    }

    const script = document.createElement('script');
    script.type = 'module';
    script.src = entry.url;
    // onload só diz que o script rodou; a tag pode ainda não estar registrada (ou nunca ser,
    // se o módulo falhar ao ler o config.json). Por isso espera a tag, com limite de tempo.
    script.onload = () => aguardarElemento(entry.tag).then(resolve, reject);
    script.onerror = () => reject(new Error(`não foi possível baixar ${entry.url}`));
    document.head.appendChild(script);
  });
}

async function abrirMicrofrontend(entry: Microfrontend, button: HTMLButtonElement): Promise<void> {
  nav.querySelectorAll('button').forEach((item) => item.removeAttribute('aria-current'));
  button.setAttribute('aria-current', 'true');

  outlet.replaceChildren(document.createElement(entry.tag));

  try {
    await carregarScript(entry);
  } catch (erro) {
    console.error(`[portal] Falha ao carregar "${entry.title}"`, erro);
    // Se o usuário já abriu outro micro-frontend enquanto este esperava, não apaga a tela dele.
    if (button.getAttribute('aria-current') === 'true') {
      const motivo = erro instanceof Error ? erro.message : 'erro desconhecido';
      mostrarMensagem(`Não foi possível carregar "${entry.title}": ${motivo}. Veja o console.`);
    }
  }
}

async function iniciar(): Promise<void> {
  try {
    const response = await fetch('/microfrontends.json');

    if (!response.ok) {
      throw new Error(`Status ${response.status}`);
    }

    const microfrontends: Microfrontend[] = await response.json();

    for (const entry of microfrontends) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = entry.title;
      button.addEventListener('click', () => abrirMicrofrontend(entry, button));
      nav.appendChild(button);
    }

    nav.querySelector('button')?.click();
  } catch {
    mostrarMensagem('Não foi possível carregar a lista de micro-frontends.');
  }
}

void iniciar();
