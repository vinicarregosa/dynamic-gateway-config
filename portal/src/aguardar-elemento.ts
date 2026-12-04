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

  return Promise.race([definido, estouro]).finally(() => clearTimeout(temporizador));
}
