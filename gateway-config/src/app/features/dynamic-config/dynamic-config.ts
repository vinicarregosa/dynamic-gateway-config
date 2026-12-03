import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormRecord, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatListModule } from '@angular/material/list';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { EMPTY, Subject, catchError, switchMap, tap } from 'rxjs';

import { Plugin, PluginAttribute } from './plugin.model';
import { PluginService } from './plugin.service';

type LoadStatus = 'aguardando' | 'carregando' | 'pronto' | 'erro';

@Component({
  selector: 'app-dynamic-config',
  imports: [
    MatFormFieldModule,
    MatInputModule,
    MatListModule,
    MatProgressBarModule,
    MatSelectModule,
    ReactiveFormsModule,
  ],
  templateUrl: './dynamic-config.html',
  styleUrl: './dynamic-config.css',
})
export class DynamicConfig {
  private readonly pluginService = inject(PluginService);
  private readonly pluginSelection = new Subject<Plugin>();

  // Entradas para reaproveitar o componente (por exemplo, na edição de um gateway).
  // Sem elas, o componente funciona como antes: nada escolhido e campos com o valor padrão.
  readonly pluginInicial = input<string | null>(null);
  readonly valoresIniciais = input<Record<string, string>>({});
  // No modo edição, trocar de provedor está fora de escopo (ADR-GW-03).
  readonly bloqueado = input(false);

  protected readonly plugins = signal<Plugin[]>([]);
  protected readonly pluginStatus = signal<LoadStatus>('carregando');

  // Públicos para o componente pai ler (por viewChild).
  readonly selectedPlugin = signal<Plugin | null>(null);
  readonly form = signal(new FormRecord<FormControl<string>>({}));

  protected readonly attributes = signal<PluginAttribute[]>([]);
  protected readonly attributeStatus = signal<LoadStatus>('aguardando');

  // Verdadeiro quando há provedor escolhido e os campos já foram carregados.
  // Não olha form().valid: a validade do formulário não é um signal, então o computed
  // não reagiria a mudanças. O pai confere form().valid na hora de salvar.
  readonly pronto = computed(
    () => this.selectedPlugin() !== null && this.attributeStatus() === 'pronto',
  );

  // No modo bloqueado o usuário não pode escolher outro provedor. Por isso o pai precisa saber
  // quando o provedor pedido em `pluginInicial` não pôde ser mostrado: a lista de provedores
  // falhou, o provedor não está nela ou os campos dele não carregaram.
  readonly provedorIndisponivel = computed(() => {
    const pluginInicial = this.pluginInicial();
    if (!this.bloqueado() || pluginInicial === null) {
      return false;
    }

    const listaFalhou = this.pluginStatus() === 'erro';
    const foraDaLista =
      this.pluginStatus() === 'pronto' && !this.plugins().some(({ id }) => id === pluginInicial);

    return listaFalhou || foraDaLista || this.attributeStatus() === 'erro';
  });

  constructor() {
    this.pluginService
      .getPlugins()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (plugins) => {
          this.plugins.set(plugins);
          this.pluginStatus.set('pronto');

          // Os inputs só têm valor depois da construção; a resposta da API chega depois disso.
          const plugin = plugins.find(({ id }) => id === this.pluginInicial());
          if (plugin) {
            this.selectPlugin(plugin);
          }
        },
        error: () => this.pluginStatus.set('erro'),
      });

    this.pluginSelection
      .pipe(
        tap((plugin) => {
          this.selectedPlugin.set(plugin);
          this.attributes.set([]);
          this.attributeStatus.set('carregando');
        }),
        switchMap((plugin) =>
          this.pluginService.getAttributes(plugin.id).pipe(
            catchError(() => {
              this.attributeStatus.set('erro');
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((attributes) => {
        this.form.set(this.buildForm(attributes));
        this.attributes.set(attributes);
        this.attributeStatus.set('pronto');
      });
  }

  protected selectPlugin(plugin: Plugin): void {
    const isSamePlugin = plugin.id === this.selectedPlugin()?.id;

    if (isSamePlugin && this.attributeStatus() !== 'erro') {
      return;
    }

    this.pluginSelection.next(plugin);
  }

  private buildForm(attributes: PluginAttribute[]): FormRecord<FormControl<string>> {
    const form = new FormRecord<FormControl<string>>({});

    for (const attribute of attributes) {
      const valor = this.valoresIniciais()[attribute.name] ?? attribute.default;
      form.addControl(attribute.name, new FormControl(valor, { nonNullable: true }));
    }

    return form;
  }
}
