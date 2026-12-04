import { Component, DestroyRef, computed, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';

import { FocoNoTitulo } from '../../foco-no-titulo';
import { StatusBackend } from '../backends/backend.model';
import { GatewayResponseDTO } from './gateway.model';
import { GatewayService } from './gateway.service';

type Estado = 'carregando' | 'pronto' | 'erro';

const TAMANHO_PAGINA = 10;
const INTERVALO_STATUS = 30_000;

@Component({
  selector: 'app-gateway-list',
  imports: [FocoNoTitulo, MatButtonModule, MatProgressBarModule],
  templateUrl: './gateway-list.html',
  styleUrl: './gateway-list.css',
})
export class GatewayList {
  private readonly gatewayService = inject(GatewayService);
  private readonly destroyRef = inject(DestroyRef);

  readonly novo = output<void>();
  readonly editar = output<number>();
  readonly detalhes = output<number>();

  protected readonly page = signal(0);
  protected readonly gateways = signal<GatewayResponseDTO[]>([]);
  protected readonly estado = signal<Estado>('carregando');
  protected readonly erroDeAcao = signal<string | null>(null);
  protected readonly idsOcupados = signal<number[]>([]);

  protected readonly status = signal<Partial<Record<number, StatusBackend>>>({});
  protected readonly statusAtualizando = signal(false);
  protected readonly statusAtualizadoEm = signal<Date | null>(null);

  protected readonly totalPaginas = computed(() =>
    Math.max(1, Math.ceil(this.gateways().length / TAMANHO_PAGINA)),
  );

  protected readonly visiveis = computed(() => {
    const inicio = this.page() * TAMANHO_PAGINA;
    return this.gateways().slice(inicio, inicio + TAMANHO_PAGINA);
  });

  protected readonly faixa = computed(() => {
    const total = this.gateways().length;
    if (total === 0) {
      return '0';
    }
    const inicio = this.page() * TAMANHO_PAGINA + 1;
    const fim = Math.min(inicio + TAMANHO_PAGINA - 1, total);
    return `${inicio}–${fim} de ${total}`;
  });

  private statusEmAndamento = false;
  private statusPendente = false;
  private intervalo?: ReturnType<typeof setInterval>;

  private readonly aoMudarVisibilidade = (): void => {
    if (document.visibilityState === 'visible') {
      this.atualizarStatus();
    }
  };

  constructor() {
    document.addEventListener('visibilitychange', this.aoMudarVisibilidade);
    this.destroyRef.onDestroy(() => {
      document.removeEventListener('visibilitychange', this.aoMudarVisibilidade);
      if (this.intervalo !== undefined) {
        clearInterval(this.intervalo);
      }
    });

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
          this.page.update((page) => Math.min(page, this.totalPaginas() - 1));
          this.estado.set('pronto');
          this.atualizarStatus();
          this.iniciarAtualizacaoAutomatica();
        },
        error: () => this.estado.set('erro'),
      });
  }

  protected irParaPagina(page: number): void {
    const destino = Math.min(Math.max(page, 0), this.totalPaginas() - 1);
    if (destino === this.page()) {
      return;
    }
    this.page.set(destino);
    this.atualizarStatus();
  }

  protected atualizarStatus(): void {
    if (this.statusEmAndamento) {
      this.statusPendente = true;
      return;
    }

    const ids = this.visiveis().map((gateway) => gateway.id);
    if (ids.length === 0) {
      return;
    }

    this.statusEmAndamento = true;
    this.statusAtualizando.set(true);

    forkJoin(
      ids.map((id) =>
        this.gatewayService.status(id).pipe(
          map((resposta) => [id, resposta.statusAgregado ?? 'UNKNOWN'] as const),
          catchError(() => of([id, 'UNKNOWN'] as const)),
        ),
      ),
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pares) => {
          this.status.update((atual) => {
            const proximo = { ...atual };
            for (const [id, valor] of pares) {
              proximo[id] = valor;
            }
            return proximo;
          });
          this.statusAtualizadoEm.set(new Date());
        },
        complete: () => {
          this.statusEmAndamento = false;
          this.statusAtualizando.set(false);
          if (this.statusPendente) {
            this.statusPendente = false;
            this.atualizarStatus();
          }
        },
      });
  }

  protected statusDe(gateway: GatewayResponseDTO): StatusBackend | undefined {
    return this.status()[gateway.id];
  }

  protected rotuloStatus(status: StatusBackend): string {
    switch (status) {
      case 'UP':
        return 'Operacional';
      case 'DOWN':
        return 'Indisponível';
      case 'DEGRADED':
        return 'Degradado';
      default:
        return 'Desconhecido';
    }
  }

  protected horaDaAtualizacao(): string {
    const data = this.statusAtualizadoEm();
    return data
      ? data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      : '';
  }

  protected endereco(gateway: GatewayResponseDTO): string {
    if (gateway.host && gateway.porta) {
      return `${gateway.host}:${gateway.porta}`;
    }
    return gateway.host || gateway.porta || '—';
  }

  protected alternarAtivo(gateway: GatewayResponseDTO): void {
    const pedido = gateway.ativo
      ? this.gatewayService.desativar(gateway.id)
      : this.gatewayService.ativar(gateway.id);

    this.executar(gateway.id, pedido, 'Não foi possível alterar o gateway.', (atualizado) =>
      this.gateways.update((lista) => lista.map((g) => (g.id === atualizado.id ? atualizado : g))),
    );
  }

  protected excluir(gateway: GatewayResponseDTO): void {
    if (!window.confirm(`Excluir o gateway "${gateway.nome}"?`)) {
      return;
    }

    this.executar(
      gateway.id,
      this.gatewayService.deletar(gateway.id),
      'Não foi possível excluir o gateway.',
      () => {
        const eraUltimoDaPagina = this.visiveis().length === 1 && this.page() > 0;
        this.gateways.update((lista) => lista.filter((g) => g.id !== gateway.id));
        this.status.update((atual) => {
          const proximo = { ...atual };
          delete proximo[gateway.id];
          return proximo;
        });

        if (eraUltimoDaPagina) {
          this.page.update((page) => page - 1);
          this.atualizarStatus();
        }
      },
    );
  }

  private iniciarAtualizacaoAutomatica(): void {
    if (this.intervalo !== undefined) {
      return;
    }
    this.intervalo = setInterval(() => {
      if (document.visibilityState === 'visible') {
        this.atualizarStatus();
      }
    }, INTERVALO_STATUS);
  }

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

  private liberar(id: number): void {
    this.idsOcupados.update((ids) => ids.filter((ocupado) => ocupado !== id));
  }
}
