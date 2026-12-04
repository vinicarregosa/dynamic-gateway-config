import { Component, DestroyRef, OnInit, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

import { AuditoriaItem } from '../auditoria.model';
import { AuditoriaService } from '../auditoria.service';
import { Carga } from '../carga';

@Component({
  selector: 'app-auditoria-historico',
  imports: [MatButtonModule],
  templateUrl: './auditoria-historico.html',
  styleUrl: './auditoria-historico.css',
})
export class AuditoriaHistorico implements OnInit {
  private readonly auditoriaService = inject(AuditoriaService);

  readonly entidade = input.required<'gateway' | 'backend'>();
  readonly id = input.required<number>();

  protected readonly historico = new Carga<AuditoriaItem[]>(
    () =>
      this.entidade() === 'gateway'
        ? this.auditoriaService.doGateway(this.id())
        : this.auditoriaService.doBackend(this.id()),
    inject(DestroyRef),
  );

  ngOnInit(): void {
    this.historico.carregar();
  }
}
