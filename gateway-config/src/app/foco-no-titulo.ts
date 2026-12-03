import { Directive, ElementRef, Injectable, afterNextRender, inject } from '@angular/core';

// Acessibilidade: ao trocar de tela, o foco do teclado precisa ir para a tela nova
// (senão quem usa leitor de tela não percebe que algo mudou).
// O App marca `pendente` quando o hash muda; o primeiro título que nasce depois disso recebe o foco.
// Ao abrir o módulo (deep link) `pendente` é false, então o módulo não rouba o foco da página.
@Injectable({ providedIn: 'root' })
export class PedidoDeFoco {
  pendente = false;
}

// Uso: <h2 tabindex="-1" appFocoNoTitulo>. O tabindex="-1" deixa o título receber foco por código,
// sem entrar na ordem do Tab.
@Directive({ selector: '[appFocoNoTitulo]' })
export class FocoNoTitulo {
  constructor() {
    const titulo: HTMLElement = inject(ElementRef).nativeElement;
    const pedido = inject(PedidoDeFoco);

    // Espera o título entrar na página: antes disso o navegador não aceita o foco.
    afterNextRender(() => {
      if (pedido.pendente) {
        pedido.pendente = false;
        titulo.focus();
      }
    });
  }
}
