import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, input, output } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { catchError, of, throwError } from 'rxjs';

import { FocoNoTitulo } from '../../foco-no-titulo';
import { AuditoriaHistorico } from '../auditoria/auditoria-historico';
import { Acao, Carga } from '../carga';
import { Indicador } from '../indicador/indicador';
import { GitLabPipelineDTO } from '../pipeline.model';
import {
  BackendApiCountDTO,
  BackendDbStatusDTO,
  BackendHealthStatusDTO,
  BackendResponseDTO,
  BackendVersionValidationDTO,
} from './backend.model';
import { BackendService } from './backend.service';

// Tela de detalhe de um backend: os dados, vários indicadores e as ações (verificar, validar
// versão, executar pipeline, editar, excluir). Cada indicador tem a sua Carga e cada ação tem a
// sua Acao; um indicador que falha não derruba os outros.
@Component({
  selector: 'app-backend-detail',
  imports: [
    AuditoriaHistorico,
    FocoNoTitulo,
    Indicador,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    ReactiveFormsModule,
  ],
  templateUrl: './backend-detail.html',
  styleUrl: './backend-detail.css',
})
export class BackendDetail implements OnInit {
  private readonly backendService = inject(BackendService);
  private readonly destroyRef = inject(DestroyRef);

  readonly id = input.required<number>();
  // Usado ao clicar em Voltar e depois de excluir: nos dois casos o App volta para a lista.
  readonly voltar = output<void>();
  readonly editar = output<number>();

  protected readonly dados = new Carga<BackendResponseDTO>(
    () => this.backendService.buscarPorId(this.id()),
    this.destroyRef,
  );
  protected readonly saude = new Carga<BackendHealthStatusDTO>(
    () => this.backendService.status(this.id()),
    this.destroyRef,
  );
  protected readonly versao = new Carga<string>(
    () => this.backendService.versao(this.id()),
    this.destroyRef,
  );
  protected readonly banco = new Carga<BackendDbStatusDTO>(
    () => this.backendService.statusDb(this.id()),
    this.destroyRef,
  );
  protected readonly apis = new Carga<BackendApiCountDTO>(
    () => this.backendService.contagemApis(this.id()),
    this.destroyRef,
  );
  // Backend sem pipeline: a API responde 404. Isso não é falha do indicador, é "ainda não tem
  // pipeline" (valor null); outros erros continuam sendo erro.
  protected readonly pipeline = new Carga<GitLabPipelineDTO | null>(
    () =>
      this.backendService
        .statusPipe(this.id())
        .pipe(
          catchError((falha: unknown) =>
            falha instanceof HttpErrorResponse && falha.status === 404
              ? of(null)
              : throwError(() => falha),
          ),
        ),
    this.destroyRef,
  );

  protected readonly verificacao = new Acao<BackendHealthStatusDTO>(this.destroyRef);
  protected readonly validacao = new Acao<BackendVersionValidationDTO>(this.destroyRef);
  protected readonly execucao = new Acao<GitLabPipelineDTO>(this.destroyRef);
  protected readonly exclusao = new Acao<null>(this.destroyRef);

  // Branch ou tag do "Executar pipeline". A API usa "main" quando o ref não é enviado.
  protected readonly ref = new FormControl('main', { nonNullable: true });

  ngOnInit(): void {
    this.dados.carregar();
    this.saude.carregar();
    this.versao.carregar();
    this.banco.carregar();
    this.apis.carregar();
    this.pipeline.carregar();
  }

  // POST: a API verifica, grava o resultado no backend e devolve o status novo.
  protected verificar(): void {
    this.verificacao.executar(
      this.backendService.verificar(this.id()),
      () => 'Não foi possível verificar o backend.',
      (status) => this.saude.definir(status),
    );
  }

  protected validarVersao(): void {
    this.validacao.executar(
      this.backendService.validarVersao(this.id()),
      () => 'Não foi possível validar a versão.',
    );
  }

  protected executarPipeline(): void {
    this.execucao.executar(
      this.backendService.executarPipeline(this.id(), this.ref.value.trim()),
      (falha) =>
        falha instanceof HttpErrorResponse && falha.status === 400
          ? 'O ref informado é inválido. Informe uma branch ou tag, como main.'
          : 'Não foi possível executar o pipeline.',
      (criado) => this.pipeline.definir(criado),
    );
  }

  // O confirm fica aqui, e não num componente de diálogo, para manter a POC simples
  // (o mesmo critério da lista de gateways).
  protected excluir(): void {
    const nome = this.dados.valor()?.nome ?? `#${this.id()}`;
    if (!window.confirm(`Excluir o backend "${nome}"?`)) {
      return;
    }

    this.exclusao.executar(
      this.backendService.deletar(this.id()),
      () => 'Não foi possível excluir o backend.',
      () => this.voltar.emit(),
    );
  }
}
