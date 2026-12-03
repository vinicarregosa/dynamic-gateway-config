import { DestroyRef, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription } from 'rxjs';

import { Estado } from './indicador/indicador';

// Guarda o estado e o valor de UM indicador. Cada indicador da tela tem a sua Carga,
// por isso um que falha não afeta os outros.
export class Carga<T> {
  readonly estado = signal<Estado>('carregando');
  readonly valor = signal<T | null>(null);

  private readonly buscar: () => Observable<T>;
  private readonly destroyRef: DestroyRef;
  private pedidoAtual?: Subscription;

  // `buscar` é uma função (e não um Observable pronto) porque cada carregar() faz um pedido novo.
  constructor(buscar: () => Observable<T>, destroyRef: DestroyRef) {
    this.buscar = buscar;
    this.destroyRef = destroyRef;
  }

  carregar(): void {
    // Cancela o pedido anterior ainda em andamento: se o usuário clicar em "Atualizar" duas vezes,
    // uma resposta atrasada não sobrescreve a mais nova.
    this.pedidoAtual?.unsubscribe();
    this.estado.set('carregando');

    this.pedidoAtual = this.buscar()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (valor) => {
          this.valor.set(valor);
          this.estado.set('pronto');
        },
        error: () => this.estado.set('erro'),
      });
  }

  // Para quando uma ação (verificar, executar pipeline) já devolveu o valor novo do indicador:
  // a tela usa a resposta direto, sem pedir de novo.
  definir(valor: T): void {
    this.pedidoAtual?.unsubscribe();
    this.valor.set(valor);
    this.estado.set('pronto');
  }
}

// Guarda o andamento e o resultado de UMA ação disparada por botão (verificar, executar pipeline...).
// Diferente da Carga, ela não roda sozinha: só quando o usuário clica.
export class Acao<T> {
  readonly executando = signal(false);
  // Resposta do último sucesso (null enquanto não houve, ou depois de uma nova tentativa).
  readonly resultado = signal<T | null>(null);
  readonly erro = signal<string | null>(null);

  private readonly destroyRef: DestroyRef;

  constructor(destroyRef: DestroyRef) {
    this.destroyRef = destroyRef;
  }

  executar(
    pedido: Observable<T>,
    mensagemDeErro: (falha: unknown) => string,
    aoTerminar: (resposta: T) => void = () => undefined,
  ): void {
    // Sem clique duplo: com uma ação em andamento, o clique extra é ignorado.
    if (this.executando()) {
      return;
    }
    this.executando.set(true);
    this.resultado.set(null);
    this.erro.set(null);

    pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (resposta) => {
        this.resultado.set(resposta);
        this.executando.set(false);
        aoTerminar(resposta);
      },
      error: (falha: unknown) => {
        this.erro.set(mensagemDeErro(falha));
        this.executando.set(false);
      },
    });
  }
}
