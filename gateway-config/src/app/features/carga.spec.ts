import { DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';

import { Acao, Carga } from './carga';

describe('Carga', () => {
  let destroyRef: DestroyRef;

  beforeEach(() => {
    destroyRef = TestBed.inject(DestroyRef);
  });

  it('começa carregando, sem valor', () => {
    const carga = new Carga(() => of(1), destroyRef);

    expect(carga.estado()).toBe('carregando');
    expect(carga.valor()).toBeNull();
  });

  it('fica pronta com o valor quando o pedido responde', () => {
    const carga = new Carga(() => of('1.0.0'), destroyRef);

    carga.carregar();

    expect(carga.estado()).toBe('pronto');
    expect(carga.valor()).toBe('1.0.0');
  });

  it('fica em erro quando o pedido falha', () => {
    const carga = new Carga(() => throwError(() => new Error('falhou')), destroyRef);

    carga.carregar();

    expect(carga.estado()).toBe('erro');
  });

  it('volta a "carregando" enquanto busca de novo e mantém o valor antigo até chegar o novo', () => {
    const respostas = [new Subject<string>(), new Subject<string>()];
    let chamada = 0;
    const carga = new Carga(() => respostas[chamada++], destroyRef);

    carga.carregar();
    respostas[0].next('velho');
    expect(carga.valor()).toBe('velho');

    carga.carregar();
    expect(carga.estado()).toBe('carregando');
    expect(carga.valor()).toBe('velho');
    respostas[1].next('novo');
    expect(carga.estado()).toBe('pronto');
    expect(carga.valor()).toBe('novo');
  });

  it('ignora a resposta atrasada de um pedido que já foi substituído', () => {
    const respostas = [new Subject<string>(), new Subject<string>()];
    let chamada = 0;
    const carga = new Carga(() => respostas[chamada++], destroyRef);

    carga.carregar();
    carga.carregar();
    respostas[1].next('novo');
    // O primeiro pedido responde por último: sem o unsubscribe, ele sobrescreveria o valor novo.
    respostas[0].next('velho');

    expect(carga.valor()).toBe('novo');
  });

  it('definir usa o valor direto e deixa a carga pronta', () => {
    const carga = new Carga<string>(() => throwError(() => new Error('falhou')), destroyRef);
    carga.carregar();
    expect(carga.estado()).toBe('erro');

    carga.definir('direto');

    expect(carga.estado()).toBe('pronto');
    expect(carga.valor()).toBe('direto');
  });
});

describe('Acao', () => {
  let destroyRef: DestroyRef;

  beforeEach(() => {
    destroyRef = TestBed.inject(DestroyRef);
  });

  it('guarda o resultado e chama aoTerminar quando dá certo', () => {
    const acao = new Acao<string>(destroyRef);
    const aoTerminar = vi.fn();

    acao.executar(of('ok'), () => 'erro', aoTerminar);

    expect(acao.resultado()).toBe('ok');
    expect(acao.erro()).toBeNull();
    expect(acao.executando()).toBe(false);
    expect(aoTerminar).toHaveBeenCalledWith('ok');
  });

  it('guarda a mensagem de erro e não chama aoTerminar quando falha', () => {
    const acao = new Acao<string>(destroyRef);
    const aoTerminar = vi.fn();

    acao.executar(
      throwError(() => new Error('x')),
      () => 'Deu errado.',
      aoTerminar,
    );

    expect(acao.erro()).toBe('Deu errado.');
    expect(acao.resultado()).toBeNull();
    expect(acao.executando()).toBe(false);
    expect(aoTerminar).not.toHaveBeenCalled();
  });

  it('ignora um segundo clique enquanto a ação está em andamento', () => {
    const acao = new Acao<string>(destroyRef);
    const primeira = new Subject<string>();
    const assinouSegunda = vi.fn();
    // Um Observable só começa o pedido quando alguém se inscreve nele.
    const segunda = new Observable<string>(() => assinouSegunda());

    acao.executar(primeira, () => 'erro');
    expect(acao.executando()).toBe(true);
    acao.executar(segunda, () => 'erro');

    expect(assinouSegunda).not.toHaveBeenCalled();
  });

  it('limpa o resultado e o erro anteriores ao executar de novo', () => {
    const acao = new Acao<string>(destroyRef);
    acao.executar(
      throwError(() => new Error('x')),
      () => 'Deu errado.',
    );
    expect(acao.erro()).not.toBeNull();

    const resposta = new Subject<string>();
    acao.executar(resposta, () => 'Deu errado.');

    expect(acao.erro()).toBeNull();
    expect(acao.executando()).toBe(true);
  });
});
