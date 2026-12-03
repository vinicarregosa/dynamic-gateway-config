import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

export type Estado = 'carregando' | 'pronto' | 'erro';

// Caixa de um indicador (versão, status, contagem...). Só desenha: quem busca os dados é o pai,
// que informa o `estado` e coloca o conteúdo dentro da tag. O conteúdo só aparece quando pronto.
// O estado sempre aparece em texto ("Carregando…", "Erro: ..."), nunca só por cor.
@Component({
  selector: 'app-indicador',
  imports: [MatButtonModule],
  templateUrl: './indicador.html',
  styleUrl: './indicador.css',
})
export class Indicador {
  readonly titulo = input.required<string>();
  readonly estado = input.required<Estado>();
  // O pai decide o que fazer ao clicar em "Tentar de novo" (em geral, buscar de novo).
  readonly tentar = output<void>();
}
