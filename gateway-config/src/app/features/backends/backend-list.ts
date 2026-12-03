import { Component, DestroyRef, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { EMPTY, Subject, catchError, switchMap, tap } from 'rxjs';

import { FocoNoTitulo } from '../../foco-no-titulo';
import { Acao } from '../carga';
import { BackendResponseDTO, PageBackendResponseDTO } from './backend.model';
import { BackendService } from './backend.service';

type Estado = 'carregando' | 'pronto' | 'erro';

const TAMANHO_PAGINA = 5;

@Component({
  selector: 'app-backend-list',
  imports: [FocoNoTitulo, MatButtonModule, MatProgressBarModule],
  templateUrl: './backend-list.html',
  styleUrl: './backend-list.css',
})
export class BackendList {
  private readonly backendService = inject(BackendService);
  private readonly pedidosDePagina = new Subject<number>();

  // O pai (App) decide para qual tela ir; a lista só avisa o que o usuário pediu.
  readonly novo = output<void>();
  readonly detalhes = output<number>();
  readonly editar = output<number>();

  // Excluir um backend. Com uma exclusão em andamento, os botões das linhas ficam desabilitados.
  protected readonly exclusao = new Acao<null>(inject(DestroyRef));

  protected readonly page = signal(0);
  protected readonly pagina = signal<PageBackendResponseDTO | null>(null);
  protected readonly estado = signal<Estado>('carregando');

  constructor() {
    // switchMap descarta a resposta de uma página antiga se o usuário pedir outra antes dela chegar.
    this.pedidosDePagina
      .pipe(
        tap(() => this.estado.set('carregando')),
        switchMap((page) =>
          this.backendService.listar({ page, size: TAMANHO_PAGINA }).pipe(
            catchError(() => {
              this.estado.set('erro');
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((pagina) => {
        this.pagina.set(pagina);
        this.estado.set('pronto');
      });

    this.pedidosDePagina.next(this.page());
  }

  protected irParaPagina(page: number): void {
    this.page.set(page);
    this.pedidosDePagina.next(page);
  }

  protected tentarDeNovo(): void {
    this.pedidosDePagina.next(this.page());
  }

  // O confirm fica aqui, e não num componente de diálogo, para manter a POC simples
  // (o mesmo critério da lista de gateways).
  protected excluir(backend: BackendResponseDTO): void {
    if (!window.confirm(`Excluir o backend "${backend.nome}"?`)) {
      return;
    }

    this.exclusao.executar(
      this.backendService.deletar(backend.id),
      () => 'Não foi possível excluir o backend.',
      () => {
        // Se era o único item de uma página que não é a primeira, volta uma página.
        const ficouVazia = this.pagina()?.numberOfElements === 1 && this.page() > 0;
        this.irParaPagina(ficouVazia ? this.page() - 1 : this.page());
      },
    );
  }
}
