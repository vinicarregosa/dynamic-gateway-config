import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

export type Estado = 'carregando' | 'pronto' | 'erro';

@Component({
  selector: 'app-indicador',
  imports: [MatButtonModule],
  templateUrl: './indicador.html',
  styleUrl: './indicador.css',
})
export class Indicador {
  readonly titulo = input.required<string>();
  readonly estado = input.required<Estado>();
  readonly tentar = output<void>();
}
