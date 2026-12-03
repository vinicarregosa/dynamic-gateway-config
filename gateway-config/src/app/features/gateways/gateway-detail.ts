import { Component, DestroyRef, OnInit, inject, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

import { FocoNoTitulo } from '../../foco-no-titulo';
import { escreverRota } from '../../rota';
import { AuditoriaHistorico } from '../auditoria/auditoria-historico';
import { Acao, Carga } from '../carga';
import { Indicador } from '../indicador/indicador';
import { GitLabPipelineDTO } from '../pipeline.model';
import {
  GatewayEndpointCountDTO,
  GatewayHealthStatusDTO,
  GatewayResponseDTO,
  GatewayVersionDTO,
} from './gateway.model';
import { GatewayService } from './gateway.service';

// Tela de detalhe de um gateway: os dados e vários indicadores, cada um com a sua Carga
// (estado e valor próprios). Um indicador que falha não derruba os outros.
@Component({
  selector: 'app-gateway-detail',
  imports: [AuditoriaHistorico, FocoNoTitulo, Indicador, MatButtonModule],
  templateUrl: './gateway-detail.html',
  styleUrl: './gateway-detail.css',
})
export class GatewayDetail implements OnInit {
  private readonly gatewayService = inject(GatewayService);
  private readonly destroyRef = inject(DestroyRef);

  readonly id = input.required<number>();
  readonly voltar = output<void>();

  protected readonly dados = new Carga<GatewayResponseDTO>(
    () => this.gatewayService.buscarPorId(this.id()),
    this.destroyRef,
  );
  protected readonly status = new Carga<GatewayHealthStatusDTO>(
    () => this.gatewayService.status(this.id()),
    this.destroyRef,
  );
  protected readonly versao = new Carga<GatewayVersionDTO>(
    () => this.gatewayService.versao(this.id()),
    this.destroyRef,
  );
  protected readonly contagem = new Carga<GatewayEndpointCountDTO>(
    () => this.gatewayService.contagemEndpoints(this.id()),
    this.destroyRef,
  );
  protected readonly pipelines = new Carga<GitLabPipelineDTO[]>(
    () => this.gatewayService.pipelines(this.id()),
    this.destroyRef,
  );

  // "Consultar status" de um pipeline. Uma ação só: com uma consulta em andamento, as outras esperam.
  protected readonly consulta = new Acao<GitLabPipelineDTO>(this.destroyRef);

  ngOnInit(): void {
    this.dados.carregar();
    this.status.carregar();
    this.versao.carregar();
    this.contagem.carregar();
    this.pipelines.carregar();
  }

  // O endereço vem do rota.ts, o único lugar que conhece o formato dos hashes.
  protected enderecoDoBackend(backendId: number): string {
    return escreverRota({ nome: 'backend-detalhe', id: backendId });
  }

  protected endereco(gateway: GatewayResponseDTO): string {
    if (gateway.host && gateway.porta) {
      return `${gateway.host}:${gateway.porta}`;
    }
    return gateway.host || gateway.porta || '—';
  }

  // O swagger não tem contador de DEGRADED: o que sobra da soma está em outro estado.
  protected emOutroEstado(status: GatewayHealthStatusDTO): number {
    const contados = (status.totalUp ?? 0) + (status.totalDown ?? 0) + (status.totalUnknown ?? 0);
    return Math.max((status.totalBackends ?? 0) - contados, 0);
  }

  // Cada consulta pode avançar o pipeline no servidor (created, running, success): a linha
  // da tabela é trocada pelo pipeline que a API devolveu.
  protected consultarPipeline(pipeline: GitLabPipelineDTO): void {
    this.consulta.executar(
      this.gatewayService.statusPipeline(this.id(), pipeline.id),
      () => `Não foi possível consultar o status do pipeline ${pipeline.id}.`,
      (atualizado) =>
        this.pipelines.valor.update(
          (lista) => lista?.map((p) => (p.id === atualizado.id ? atualizado : p)) ?? null,
        ),
    );
  }
}
