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

// Navegação pelo hash da URL (#/gateways, #/gateways/2, #/backends/3/editar...), sem o roteador do Angular:
// o roteador usa o path e o <base href> da página, que pertencem à Shell (ADR-GW-01: a Shell só
// conhece a tag e a URL). O hash não precisa de fallback no servidor. Formatos em rota.ts.
// O hash é a única fonte da verdade: os botões só mudam o hash, e o evento `hashchange`
// (botão voltar/avançar, hash editado à mão ou mudado pelos botões) atualiza o signal `tela`.
// Limite: o hash é compartilhado com a Shell; outro módulo que use hash pode colidir.
@Component({
  selector: 'app-root',
  imports: [BackendDetail, BackendForm, BackendList, GatewayDetail, GatewayForm, GatewayList],
  templateUrl: './app.html',
  styleUrl: './app.css',
  encapsulation: ViewEncapsulation.ShadowDom,
})
export class App {
  private readonly pedidoDeFoco = inject(PedidoDeFoco);

  // Ao abrir o módulo, a tela já vem do hash (deep link).
  protected readonly tela = signal<Tela>(lerRota(window.location.hash));

  // O @switch do template não estreita o tipo de tela(), então o id sai daqui.
  // Só as telas de edição e de detalhe têm id: nas outras (e nos formulários novos) vale undefined.
  protected readonly idDaTela = computed(() => {
    const tela = this.tela();
    return 'id' in tela ? tela.id : undefined;
  });

  // Os detalhes sempre têm id. Uma lista com 0 ou 1 id faz o @for entregar um `number`
  // (sem undefined) ao componente.
  protected readonly idsDoDetalhe = computed(() => {
    const id = this.idDaTela();
    return id === undefined ? [] : [id];
  });

  // Qual item do menu fica ativo: os detalhes e formulários de backend também são "backends".
  protected readonly secao = computed(() => {
    const nome = this.tela().nome;
    const ehBackend = nome === 'backends' || nome === 'backend-detalhe' || nome === 'backend-form';
    return ehBackend ? 'backends' : 'gateways';
  });

  constructor() {
    // Só lê o hash e atualiza o signal; nunca reescreve o hash aqui (evita laço).
    // Se o hash novo for igual ao de agora, o navegador não dispara o evento: a tela já está certa.
    fromEvent(window, 'hashchange')
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        // O título da próxima tela que aparecer recebe o foco (ver foco-no-titulo.ts).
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

  // Cada mudança de hash cria uma entrada no histórico, e é isso que faz o botão voltar funcionar.
  private navegarPara(tela: Tela): void {
    window.location.hash = escreverRota(tela);
  }
}
