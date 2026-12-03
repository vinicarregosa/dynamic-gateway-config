import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Estado, Indicador } from './indicador';

// O Indicador só desenha: um componente de teste faz o papel do pai.
@Component({
  imports: [Indicador],
  template: `
    <app-indicador titulo="Versão" [estado]="estado()" (tentar)="tentativas.set(tentativas() + 1)">
      <p class="conteudo">1.0.0</p>
    </app-indicador>
  `,
})
class PaiDeTeste {
  readonly estado = signal<Estado>('carregando');
  readonly tentativas = signal(0);
}

describe('Indicador', () => {
  let fixture: ComponentFixture<PaiDeTeste>;
  let element: HTMLElement;

  const botao = () => element.querySelector<HTMLButtonElement>('button');

  async function mudarPara(estado: Estado): Promise<void> {
    fixture.componentInstance.estado.set(estado);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    fixture = TestBed.createComponent(PaiDeTeste);
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('mostra o título e, carregando, o texto "Carregando" sem o conteúdo', () => {
    expect(element.querySelector('h3')?.textContent).toContain('Versão');
    expect(element.querySelector('[role="status"]')?.textContent).toContain('Carregando');
    expect(element.querySelector('.conteudo')).toBeNull();
    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(botao()).toBeNull();
  });

  it('pronto, mostra só o conteúdo', async () => {
    await mudarPara('pronto');

    expect(element.querySelector('.conteudo')?.textContent).toBe('1.0.0');
    expect(element.querySelector('[role="status"]')).toBeNull();
    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(botao()).toBeNull();
  });

  it('com erro, avisa em texto com role="alert", esconde o conteúdo e oferece "Tentar de novo"', async () => {
    await mudarPara('erro');

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Erro');
    expect(element.querySelector('.conteudo')).toBeNull();
    expect(botao()?.textContent).toContain('Tentar de novo');
  });

  it('"Tentar de novo" emite `tentar` uma vez por clique', async () => {
    await mudarPara('erro');

    botao()!.click();
    expect(fixture.componentInstance.tentativas()).toBe(1);

    botao()!.click();
    expect(fixture.componentInstance.tentativas()).toBe(2);
  });

  it('volta a mostrar o conteúdo depois de um erro quando o estado fica pronto', async () => {
    await mudarPara('erro');
    await mudarPara('pronto');

    expect(element.querySelector('.conteudo')).not.toBeNull();
    expect(element.querySelector('[role="alert"]')).toBeNull();
  });
});
