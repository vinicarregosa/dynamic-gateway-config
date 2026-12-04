import { Directive, ElementRef, Injectable, afterNextRender, inject } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class PedidoDeFoco {
  pendente = false;
}

@Directive({ selector: '[appFocoNoTitulo]' })
export class FocoNoTitulo {
  constructor() {
    const titulo: HTMLElement = inject(ElementRef).nativeElement;
    const pedido = inject(PedidoDeFoco);

    afterNextRender(() => {
      if (pedido.pendente) {
        pedido.pendente = false;
        titulo.focus();
      }
    });
  }
}
