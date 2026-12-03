// Espera a tag ser registrada (customElements.define) ou rejeita depois de `limiteMs`.
// O micro-frontend registra a tag de forma assíncrona (busca o config.json e inicia o Angular),
// então checar `customElements.get` logo após o carregamento do script não basta.
// `registro` só existe para poder trocar o customElements por um falso em testes.
export function aguardarElemento(
  tag: string,
  limiteMs = 5000,
  registro: Pick<CustomElementRegistry, 'whenDefined'> = customElements,
): Promise<void> {
  let temporizador: ReturnType<typeof setTimeout> | undefined;

  const estouro = new Promise<never>((_, reject) => {
    temporizador = setTimeout(
      () => reject(new Error(`o módulo não registrou o elemento <${tag}> em ${limiteMs / 1000} s`)),
      limiteMs,
    );
  });
  const definido = registro.whenDefined(tag).then(() => undefined);

  // Quem terminar primeiro decide; depois limpa o temporizador para não deixá-lo pendente.
  return Promise.race([definido, estouro]).finally(() => clearTimeout(temporizador));
}
