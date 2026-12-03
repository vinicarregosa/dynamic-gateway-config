import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';

import { FocoNoTitulo } from '../../foco-no-titulo';
import { BackendResponseDTO } from '../backends/backend.model';
import { BackendService } from '../backends/backend.service';
import { DynamicConfig } from '../dynamic-config/dynamic-config';
import { GatewayCreateDTO, GatewayResponseDTO } from './gateway.model';
import { GatewayService } from './gateway.service';

type Estado = 'carregando' | 'pronto' | 'erro';

// Corpo de erro da API (400): { status, message, timestamp, errors?: [{ campo, mensagem }] }.
interface ErroDeCampo {
  campo: string;
  mensagem: string;
}
interface ErroDaApi {
  message?: string;
  errors?: ErroDeCampo[];
}
// O que a tela mostra no bloco de erro: uma mensagem e, se houver, os erros por campo.
interface ErroNaTela {
  mensagem: string;
  campos: ErroDeCampo[];
}

// Restrições copiadas do swagger (GatewayCreateDTO).
const REGEX_IP = /^((25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)(\.|$)){4}$/;
const INTEIRO = /^-?\d+$/;
const TAMANHO_MAXIMO_DA_TAG = 100;

// As tags são digitadas em um campo de texto, separadas por vírgula (ex.: "pagamento, producao").
// Um campo de texto simples basta para a POC e evita um componente de chips;
// o swagger só exige uma lista de textos com até 100 caracteres cada.
function separarTags(texto: string): string[] {
  return texto
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag !== '');
}

function tagsValidas(controle: AbstractControl<string>): ValidationErrors | null {
  const longa = separarTags(controle.value).some((tag) => tag.length > TAMANHO_MAXIMO_DA_TAG);
  return longa ? { tagLonga: true } : null;
}

function criarFormulario() {
  const texto = (...validadores: ValidatorFn[]) =>
    new FormControl('', { nonNullable: true, validators: validadores });

  return new FormGroup({
    // No swagger só nome, contextPath e backendIds são obrigatórios (no POST). O backendIds é
    // obrigatório como campo (sempre enviado, mesmo `[]`), não como lista com itens: por isso só
    // nome e contextPath são exigidos no formulário, também na edição.
    nome: texto(Validators.required, Validators.maxLength(100)),
    enderecoIp: texto(Validators.pattern(REGEX_IP)),
    contextPath: texto(Validators.required, Validators.maxLength(150)),
    // Exatamente 4 caracteres. Vazio passa: os validadores do Angular ignoram valor vazio.
    porta: texto(Validators.minLength(4), Validators.maxLength(4)),
    host: texto(Validators.maxLength(150)),
    descricao: texto(Validators.maxLength(255)),
    urlMetricas: texto(Validators.maxLength(255)),
    urlInterna: texto(Validators.maxLength(255)),
    urlExterna: texto(Validators.maxLength(255)),
    gitlabId: new FormControl<number | null>(null, [Validators.pattern(INTEIRO)]),
    tentativasRetentativa: new FormControl<number | null>(null, [
      Validators.min(0),
      Validators.max(10),
      Validators.pattern(INTEIRO),
    ]),
    rateLimit: new FormControl<number | null>(null, [
      Validators.min(1),
      Validators.max(10000),
      Validators.pattern(INTEIRO),
    ]),
    ativo: new FormControl(true, { nonNullable: true }),
    tags: texto(tagsValidas),
    backendIds: new FormControl<number[]>([], { nonNullable: true }),
  });
}

type Campo = keyof ReturnType<typeof criarFormulario>['controls'];

@Component({
  selector: 'app-gateway-form',
  imports: [
    DynamicConfig,
    FocoNoTitulo,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    ReactiveFormsModule,
  ],
  templateUrl: './gateway-form.html',
  styleUrl: './gateway-form.css',
})
export class GatewayForm implements OnInit {
  private readonly gatewayService = inject(GatewayService);
  private readonly backendService = inject(BackendService);
  private readonly destroyRef = inject(DestroyRef);

  // null = gateway novo; um número = edição do gateway com esse id.
  readonly id = input<number | null>(null);
  // Um só aviso ao pai, usado ao salvar e ao cancelar: nos dois casos o App só precisa
  // voltar para a lista. Se um dia o pai tiver que reagir ao salvamento, vira `salvo` separado.
  readonly voltar = output<void>();

  // Público para os testes lerem os valores e a validade.
  readonly form = criarFormulario();

  // O pai lê o provedor escolhido direto do DynamicConfig, só na hora de salvar (sem eventos).
  protected readonly dynamicConfig = viewChild(DynamicConfig);

  protected readonly modoEdicao = computed(() => this.id() !== null);
  protected readonly estado = signal<Estado>('carregando');
  protected readonly gateway = signal<GatewayResponseDTO | null>(null);
  protected readonly backends = signal<BackendResponseDTO[]>([]);
  protected readonly backendsComErro = signal(false);
  protected readonly enviando = signal(false);
  protected readonly erro = signal<ErroNaTela | null>(null);

  ngOnInit(): void {
    this.carregarBackends();
    this.carregarGateway();
  }

  // Lista só a primeira página (até 100 backends): basta para a POC.
  private carregarBackends(): void {
    this.backendService
      .listar({ page: 0, size: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pagina) => this.backends.set(pagina.content),
        error: () => this.backendsComErro.set(true),
      });
  }

  protected carregarGateway(): void {
    const id = this.id();
    if (id === null) {
      this.estado.set('pronto');
      return;
    }

    this.estado.set('carregando');
    this.gatewayService
      .buscarPorId(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (gateway) => {
          this.preencher(gateway);
          this.gateway.set(gateway);
          this.estado.set('pronto');
        },
        error: () => this.estado.set('erro'),
      });
  }

  // O swagger não marca nada como obrigatório na resposta: o que faltar vira o valor vazio.
  private preencher(gateway: GatewayResponseDTO): void {
    this.form.setValue({
      nome: gateway.nome,
      enderecoIp: gateway.enderecoIp ?? '',
      contextPath: gateway.contextPath ?? '',
      porta: gateway.porta ?? '',
      host: gateway.host ?? '',
      descricao: gateway.descricao ?? '',
      urlMetricas: gateway.urlMetricas ?? '',
      urlInterna: gateway.urlInterna ?? '',
      urlExterna: gateway.urlExterna ?? '',
      gitlabId: gateway.gitlabId ?? null,
      tentativasRetentativa: gateway.tentativasRetentativa ?? null,
      rateLimit: gateway.rateLimit ?? null,
      ativo: gateway.ativo ?? false,
      tags: (gateway.tags ?? []).join(', '),
      // A API real só devolve `backends` (objetos); o mock devolve também `backendIds`.
      backendIds: gateway.backendIds ?? gateway.backends?.map(({ id }) => id) ?? [],
    });
  }

  protected cancelar(): void {
    this.voltar.emit();
  }

  protected salvar(): void {
    if (this.enviando()) {
      return;
    }
    this.erro.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const provedor = this.lerProvedor();
    if (provedor === null) {
      return;
    }

    const dados = this.montarDados(provedor);
    const id = this.id();
    const pedido =
      id === null ? this.gatewayService.criar(dados) : this.gatewayService.atualizar(id, dados);

    this.enviando.set(true);
    pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      // No sucesso o botão continua desabilitado: o pai troca de tela logo em seguida.
      next: () => this.voltar.emit(),
      error: (falha: unknown) => {
        this.erro.set(this.descreverFalha(falha));
        this.enviando.set(false);
      },
    });
  }

  // Lê o provedor escolhido no DynamicConfig. Devolve:
  // - {} quando não há provedor a enviar (gateway novo sem provedor, gateway sem provedor, ou
  //   provedor indisponível na edição: sem `plugin` no PUT, o mock mantém o que já estava guardado);
  // - { plugin, configuracao } quando há provedor com os campos prontos;
  // - null quando não dá para enviar ainda (já avisou o usuário).
  private lerProvedor(): { plugin?: string; configuracao?: Record<string, string> } | null {
    const config = this.dynamicConfig();
    const plugin = config?.selectedPlugin();

    if (!config || !plugin || config.provedorIndisponivel()) {
      return {};
    }

    if (!config.pronto()) {
      this.erro.set({
        mensagem: 'Os campos do provedor ainda não carregaram. Aguarde ou tente escolher de novo.',
        campos: [],
      });
      return null;
    }

    if (config.form().invalid) {
      config.form().markAllAsTouched();
      this.erro.set({ mensagem: 'Corrija os campos de configuração do provedor.', campos: [] });
      return null;
    }

    return { plugin: plugin.id, configuracao: config.form().getRawValue() };
  }

  // Monta o corpo do POST/PUT. Opcional vazio não vai no corpo (o JSON ignora `undefined`).
  private montarDados(provedor: {
    plugin?: string;
    configuracao?: Record<string, string>;
  }): GatewayCreateDTO {
    const valores = this.form.getRawValue();

    return {
      nome: valores.nome,
      contextPath: valores.contextPath,
      backendIds: valores.backendIds,
      ativo: valores.ativo,
      tags: separarTags(valores.tags),
      // O contrato não aceita IP nem porta vazios: se estiverem vazios, não são enviados.
      enderecoIp: valores.enderecoIp || undefined,
      porta: valores.porta || undefined,
      host: this.textoOpcional(valores.host),
      descricao: this.textoOpcional(valores.descricao),
      urlMetricas: this.textoOpcional(valores.urlMetricas),
      urlInterna: this.textoOpcional(valores.urlInterna),
      urlExterna: this.textoOpcional(valores.urlExterna),
      gitlabId: valores.gitlabId ?? undefined,
      tentativasRetentativa: valores.tentativasRetentativa ?? undefined,
      rateLimit: valores.rateLimit ?? undefined,
      ...provedor,
    };
  }

  // Texto vazio: na criação não é enviado; na edição vai vazio, para o usuário poder apagar o valor.
  private textoOpcional(valor: string): string | undefined {
    return valor === '' && !this.modoEdicao() ? undefined : valor;
  }

  private descreverFalha(falha: unknown): ErroNaTela {
    if (falha instanceof HttpErrorResponse && falha.status === 400) {
      const corpo = falha.error as ErroDaApi | null;
      return {
        mensagem: corpo?.message ?? 'Os dados enviados são inválidos.',
        campos: corpo?.errors ?? [],
      };
    }
    return { mensagem: 'Não foi possível salvar o gateway. Tente de novo.', campos: [] };
  }

  // Mensagem em português para o primeiro erro de validação do campo.
  protected mensagemDe(campo: Campo): string {
    const erros = this.form.controls[campo].errors;
    if (!erros) {
      return '';
    }

    if (erros['required']) {
      return 'Campo obrigatório.';
    }
    if (campo === 'porta') {
      return 'A porta deve ter exatamente 4 caracteres.';
    }
    if (erros['maxlength']) {
      return `Use no máximo ${erros['maxlength'].requiredLength} caracteres.`;
    }
    if (erros['pattern']) {
      return campo === 'enderecoIp'
        ? 'Informe um endereço IPv4 válido, como 192.168.1.10.'
        : 'Informe um número inteiro.';
    }
    if (erros['min']) {
      return `O valor mínimo é ${erros['min'].min}.`;
    }
    if (erros['max']) {
      return `O valor máximo é ${erros['max'].max}.`;
    }
    if (erros['tagLonga']) {
      return `Cada tag deve ter no máximo ${TAMANHO_MAXIMO_DA_TAG} caracteres.`;
    }
    return 'Valor inválido.';
  }
}
