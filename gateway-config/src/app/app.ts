import { Component, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { fromEvent } from 'rxjs';

import { BackendDetail } from './features/backends/backend-detail';
import { BackendForm } from './features/backends/backend-form';
import { BackendList } from './features/backends/backend-list';
import { GatewayDetail } from './features/gateways/gateway-detail';
import { GatewayForm } from './features/gateways/gateway-form';
import { GatewayList } from './features/gateways/gateway-list';
import { PedidoDeFoco } from './foco-no-titulo';
import { Tela, escreverRota, lerRota } from './rota';

@Component({
  selector: 'app-root',
  imports: [BackendDetail, BackendForm, BackendList, GatewayDetail, GatewayForm, GatewayList],
  templateUrl: './app.html',
  styleUrl: './app.css',
  encapsulation: ViewEncapsulation.ShadowDom,
})
export class App {
  private readonly pedidoDeFoco = inject(PedidoDeFoco);

  protected readonly tela = signal<Tela>(lerRota(window.location.hash));

  protected readonly idDaTela = computed(() => {
    const tela = this.tela();
    return 'id' in tela ? tela.id : undefined;
  });

  protected readonly idsDoDetalhe = computed(() => {
    const id = this.idDaTela();
    return id === undefined ? [] : [id];
  });

  protected readonly secao = computed(() => {
    const nome = this.tela().nome;
    const ehBackend = nome === 'backends' || nome === 'backend-detalhe' || nome === 'backend-form';
    return ehBackend ? 'backends' : 'gateways';
  });

  constructor() {
    fromEvent(window, 'hashchange')
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        this.pedidoDeFoco.pendente = true;
        this.tela.set(lerRota(window.location.hash));
      });
  }

  protected irParaGateways(): void {
    this.navegarPara({ nome: 'gateways' });
  }

  protected irParaBackends(): void {
    this.navegarPara({ nome: 'backends' });
  }

  protected abrirFormulario(id?: number): void {
    this.navegarPara({ nome: 'form', id });
  }

  protected abrirDetalheDoGateway(id: number): void {
    this.navegarPara({ nome: 'gateway-detalhe', id });
  }

  protected abrirDetalheDoBackend(id: number): void {
    this.navegarPara({ nome: 'backend-detalhe', id });
  }

  protected abrirFormularioDeBackend(id?: number): void {
    this.navegarPara({ nome: 'backend-form', id });
  }

  private navegarPara(tela: Tela): void {
    window.location.hash = escreverRota(tela);
  }
}
