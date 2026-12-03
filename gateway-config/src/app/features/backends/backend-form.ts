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
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';

import { FocoNoTitulo } from '../../foco-no-titulo';
import {
  AmbienteBackend,
  BackendCreateDTO,
  BackendResponseDTO,
  BackendUpdateDTO,
  StatusBackend,
} from './backend.model';
import { BackendService } from './backend.service';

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

const INTEIRO = /^-?\d+$/;
const STATUS: StatusBackend[] = ['UP', 'DOWN', 'DEGRADED', 'UNKNOWN'];
const AMBIENTES: AmbienteBackend[] = ['DEV', 'HML', 'PRD'];

// `stack` e `techTags` são digitadas em um campo de texto, separadas por vírgula
// (ex.: "Java, Spring"), como as tags do gateway. O swagger só pede uma lista de textos.
function separarPorVirgula(texto: string): string[] {
  return texto
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

function criarFormulario() {
  const texto = (...validadores: ValidatorFn[]) =>
    new FormControl('', { nonNullable: true, validators: validadores });

  return new FormGroup({
    // Decisão do dono: na tela só o nome é obrigatório. Os limites de tamanho vêm do swagger.
    nome: texto(Validators.required, Validators.maxLength(100)),
    descricao: texto(Validators.maxLength(255)),
    versao: texto(Validators.maxLength(20)),
    gitlabId: new FormControl<number | null>(null, [Validators.pattern(INTEIRO)]),
    status: new FormControl<StatusBackend>('UNKNOWN', { nonNullable: true }),
    ambiente: new FormControl<AmbienteBackend>('DEV', { nonNullable: true }),
    responsavel: texto(Validators.maxLength(20)),
    baseUrl: texto(Validators.maxLength(255)),
    urlRepo: texto(Validators.maxLength(255)),
    urlDocumentacao: texto(Validators.maxLength(255)),
    urlLogs: texto(Validators.maxLength(255)),
    urlHealthCheck: texto(Validators.maxLength(255)),
    apiNumero: texto(),
    stack: texto(),
    techTags: texto(),
  });
}

type Campo = keyof ReturnType<typeof criarFormulario>['controls'];

@Component({
  selector: 'app-backend-form',
  imports: [
    FocoNoTitulo,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    ReactiveFormsModule,
  ],
  templateUrl: './backend-form.html',
  styleUrl: './backend-form.css',
})
export class BackendForm implements OnInit {
  private readonly backendService = inject(BackendService);
  private readonly destroyRef = inject(DestroyRef);

  // null = backend novo; um número = edição do backend com esse id.
  readonly id = input<number | null>(null);
  // Um só aviso ao pai, usado ao salvar e ao cancelar: nos dois casos o App volta para a lista.
  readonly voltar = output<void>();

  // Público para os testes lerem os valores e a validade.
  readonly form = criarFormulario();

  protected readonly status = STATUS;
  protected readonly ambientes = AMBIENTES;

  protected readonly modoEdicao = computed(() => this.id() !== null);
  protected readonly estado = signal<Estado>('carregando');
  protected readonly enviando = signal(false);
  protected readonly erro = signal<ErroNaTela | null>(null);

  ngOnInit(): void {
    this.carregarBackend();
  }

  protected carregarBackend(): void {
    const id = this.id();
    if (id === null) {
      this.estado.set('pronto');
      return;
    }

    this.estado.set('carregando');
    this.backendService
      .buscarPorId(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (backend) => {
          this.preencher(backend);
          this.estado.set('pronto');
        },
        error: () => this.estado.set('erro'),
      });
  }

  // O swagger não marca nada como obrigatório na resposta: o que faltar vira o valor vazio.
  private preencher(backend: BackendResponseDTO): void {
    this.form.setValue({
      nome: backend.nome,
      descricao: backend.descricao ?? '',
      versao: backend.versao ?? '',
      gitlabId: backend.gitlabId ?? null,
      status: backend.status ?? 'UNKNOWN',
      ambiente: backend.ambiente ?? 'DEV',
      responsavel: backend.responsavel ?? '',
      baseUrl: backend.baseUrl ?? '',
      urlRepo: backend.urlRepo ?? '',
      urlDocumentacao: backend.urlDocumentacao ?? '',
      urlLogs: backend.urlLogs ?? '',
      urlHealthCheck: backend.urlHealthCheck ?? '',
      apiNumero: backend.apiNumero ?? '',
      stack: (backend.stack ?? []).join(', '),
      techTags: (backend.techTags ?? []).join(', '),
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

    const dados = this.montarDados();
    const id = this.id();
    // O `gitlabId` é obrigatório na criação (swagger) mas pode ficar vazio na tela. Sem ele a API
    // responde 400 e a mensagem aparece abaixo, no campo certo; por isso o `as`.
    const pedido =
      id === null
        ? this.backendService.criar(dados as BackendCreateDTO)
        : this.backendService.atualizar(id, dados);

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

  // Monta o corpo do POST/PUT. Texto vazio vai como "" (o swagger aceita, e na edição isso
  // permite apagar o valor). Só o gitlabId vazio não vai: é um número e não existe "número vazio".
  // `ultimoStatus`, `detalhesErro` e `dataUltimaVerificacao` não são editados aqui (o "verificar" cuida deles).
  private montarDados(): BackendUpdateDTO {
    const valores = this.form.getRawValue();

    return {
      nome: valores.nome,
      descricao: valores.descricao,
      versao: valores.versao,
      gitlabId: valores.gitlabId ?? undefined,
      status: valores.status,
      ambiente: valores.ambiente,
      responsavel: valores.responsavel,
      baseUrl: valores.baseUrl,
      urlRepo: valores.urlRepo,
      urlDocumentacao: valores.urlDocumentacao,
      urlLogs: valores.urlLogs,
      urlHealthCheck: valores.urlHealthCheck,
      apiNumero: valores.apiNumero,
      stack: separarPorVirgula(valores.stack),
      techTags: separarPorVirgula(valores.techTags),
    };
  }

  private descreverFalha(falha: unknown): ErroNaTela {
    if (falha instanceof HttpErrorResponse && falha.status === 400) {
      const corpo = falha.error as ErroDaApi | null;
      return {
        mensagem: corpo?.message ?? 'Os dados enviados são inválidos.',
        campos: corpo?.errors ?? [],
      };
    }
    return { mensagem: 'Não foi possível salvar o backend. Tente de novo.', campos: [] };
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
    if (erros['maxlength']) {
      return `Use no máximo ${erros['maxlength'].requiredLength} caracteres.`;
    }
    if (erros['pattern']) {
      return 'Informe um número inteiro.';
    }
    return 'Valor inválido.';
  }
}
