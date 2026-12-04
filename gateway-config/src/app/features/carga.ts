import { DestroyRef, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription } from 'rxjs';

import { Estado } from './indicador/indicador';

export class Carga<T> {
  readonly estado = signal<Estado>('carregando');
  readonly valor = signal<T | null>(null);

  private readonly buscar: () => Observable<T>;
  private readonly destroyRef: DestroyRef;
  private pedidoAtual?: Subscription;

  constructor(buscar: () => Observable<T>, destroyRef: DestroyRef) {
    this.buscar = buscar;
    this.destroyRef = destroyRef;
  }

  carregar(): void {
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

  definir(valor: T): void {
    this.pedidoAtual?.unsubscribe();
    this.valor.set(valor);
    this.estado.set('pronto');
  }
}

export class Acao<T> {
  readonly executando = signal(false);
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
