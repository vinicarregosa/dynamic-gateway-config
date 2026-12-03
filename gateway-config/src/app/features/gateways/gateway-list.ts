import { Component, DestroyRef, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Observable } from 'rxjs';

import { FocoNoTitulo } from '../../foco-no-titulo';
import { GatewayResponseDTO } from './gateway.model';
import { GatewayService } from './gateway.service';

type Estado = 'carregando' | 'pronto' | 'erro';

@Component({
  selector: 'app-gateway-list',
  imports: [FocoNoTitulo, MatButtonModule, MatProgressBarModule],
  templateUrl: './gateway-list.html',
  styleUrl: './gateway-list.css',
})
export class GatewayList {
  private readonly gatewayService = inject(GatewayService);
  private readonly destroyRef = inject(DestroyRef);

  // O pai (App) decide para qual tela ir; a lista só avisa o que o usuário pediu.
  readonly novo = output<void>();
  readonly editar = output<number>();
  readonly detalhes = output<number>();

  protected readonly gateways = signal<GatewayResponseDTO[]>([]);
  protected readonly estado = signal<Estado>('carregando');
  // Mensagem de erro de ativar, desativar ou excluir (a lista continua na tela).
  protected readonly erroDeAcao = signal<string | null>(null);
  // Ids dos gateways com uma ação em andamento: desabilita os botões deles.
  // É uma lista (e não um id só) porque duas linhas podem estar ocupadas ao mesmo tempo.
  protected readonly idsOcupados = signal<number[]>([]);

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.erroDeAcao.set(null);

    this.gatewayService
      .listar()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (gateways) => {
          this.gateways.set(gateways);
          this.estado.set('pronto');
        },
        error: () => this.estado.set('erro'),
      });
  }

  protected endereco(gateway: GatewayResponseDTO): string {
    if (gateway.host && gateway.porta) {
      return `${gateway.host}:${gateway.porta}`;
    }
    return gateway.host || gateway.porta || '—';
  }

  // Ativa ou desativa e troca só a linha alterada pelo gateway que a API devolveu.
  protected alternarAtivo(gateway: GatewayResponseDTO): void {
    const pedido = gateway.ativo
      ? this.gatewayService.desativar(gateway.id)
      : this.gatewayService.ativar(gateway.id);

    this.executar(gateway.id, pedido, 'Não foi possível alterar o gateway.', (atualizado) =>
      this.gateways.update((lista) => lista.map((g) => (g.id === atualizado.id ? atualizado : g))),
    );
  }

  // O confirm fica aqui, e não num componente de diálogo, para manter a POC simples:
  // window.confirm é nativo e basta para impedir exclusão por clique acidental.
  protected excluir(gateway: GatewayResponseDTO): void {
    if (!window.confirm(`Excluir o gateway "${gateway.nome}"?`)) {
      return;
    }

    this.executar(
      gateway.id,
      this.gatewayService.deletar(gateway.id),
      'Não foi possível excluir o gateway.',
      () => this.gateways.update((lista) => lista.filter((g) => g.id !== gateway.id)),
    );
  }

  // Parte comum das ações: marca a linha como ocupada, chama a API e trata sucesso e erro.
  private executar<T>(
    id: number,
    pedido: Observable<T>,
    mensagemDeErro: string,
    aoTerminar: (resposta: T) => void,
  ): void {
    this.idsOcupados.update((ids) => [...ids, id]);
    this.erroDeAcao.set(null);

    pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (resposta) => {
        aoTerminar(resposta);
        this.liberar(id);
      },
      error: () => {
        this.erroDeAcao.set(mensagemDeErro);
        this.liberar(id);
      },
    });
  }

  // Tira só o id que terminou: as outras linhas continuam ocupadas.
  private liberar(id: number): void {
    this.idsOcupados.update((ids) => ids.filter((ocupado) => ocupado !== id));
  }
}
