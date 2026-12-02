import test from 'node:test';
import assert from 'node:assert/strict';
import { Texto, Telefone, Validacao, Moeda, Csv, Agenda, Correspondencia, Dias } from './core.js';

test('texto', () => {
  assert.equal(Texto.normalizar('  João   CONCEIÇÃO '), 'joao conceicao');
  assert.ok(Texto.corresponde('ana lisboa', 'Ana Sá', 'Lisboa'));
  assert.ok(!Texto.corresponde('ana porto', 'Ana Sá', 'Lisboa'));
  assert.ok(Texto.corresponde('912345', 'Rui', '912 345 678'));
  assert.equal(Texto.letraIndice('Élio'), 'E');
  assert.equal(Texto.letraIndice('123'), '#');
  assert.equal(Texto.iniciais('Maria da Conceição Silva'), 'MS');
  assert.deepEqual(['zé', 'Álvaro', '123', 'andré', 'Bruno'].sort(Texto.comparar), ['Álvaro', 'andré', 'Bruno', 'zé', '123']);
});
test('telefone', () => {
  assert.equal(Telefone.internacional('912 345 678'), '351912345678');
  assert.equal(Telefone.internacional('0044 7700 900123'), '447700900123');
  assert.equal(Telefone.internacional('12'), null);
  assert.equal(Telefone.formatar('+351912345678'), '+351 912 345 678');
  assert.ok(Telefone.mesmoNumero('912345678', '+351 912 345 678'));
});
test('validacao', () => {
  assert.ok(Validacao.nifValido('PT 123 456 789'));
  assert.ok(!Validacao.nifValido('123456780'));
  assert.ok(!Validacao.nifValido('412345678'));
  assert.ok(Validacao.emailValido('ana@exemplo.pt'));
  assert.ok(!Validacao.emailValido('ana@exemplo'));
});
test('moeda', () => {
  assert.equal(Moeda.ler('250.000'), 250000);
  assert.equal(Moeda.ler('250 000 €'), 250000);
  assert.equal(Moeda.ler('300k'), 300000);
  assert.equal(Moeda.ler('1,5M'), 1500000);
  assert.equal(Moeda.ler('1.234,56'), 1234);
  assert.equal(Moeda.ler('abc'), null);
  assert.equal(Moeda.formatar(1500000), '1 500 000 €');
  assert.equal(Moeda.compacto(1500000), '1,5 M€');
  assert.equal(Moeda.compacto(250000), '250 mil €');
  assert.equal(Moeda.intervalo(200000, 300000), '200 mil € – 300 mil €');
});
test('csv', () => {
  assert.equal(Csv.linha(['a', 'b;c', 'diz "ola"', null]), 'a;"b;c";"diz ""ola""";');
  assert.ok(Csv.documento(['Nome'], [['Ana']]).startsWith('﻿Nome\r\nAna\r\n'));
});
test('agenda e dias', () => {
  assert.equal(Agenda.situacao(9, 10), 'EM_ATRASO');
  assert.equal(Agenda.situacao(17, 10), 'ESTA_SEMANA');
  assert.equal(Agenda.relativo(7, 10), 'Há 3 dias');
  assert.equal(Dias.deISO(Dias.paraISO(20000)), 20000);
});
test('correspondencia', () => {
  const p = { negocio: 'VENDA', tipoImovel: 'APARTAMENTO', tipologia: 'T2', orcamentoMin: 200000, orcamentoMax: 300000, zonas: 'Lisboa, Oeiras' };
  const o = { negocio: 'VENDA', tipoImovel: 'APARTAMENTO', tipologia: 'T2', preco: 280000, localidade: 'Oeiras', zona: 'Paço de Arcos' };
  assert.equal(Correspondencia.avaliar(p, o).pontos, 100);
  assert.ok(!Correspondencia.avaliar(p, { ...o, negocio: 'ARRENDAMENTO' }).compativel);
  assert.ok(Correspondencia.avaliar(p, { ...o, preco: 320000 }).compativel);
  assert.ok(!Correspondencia.avaliar(p, { ...o, preco: 400000 }).compativel);
  assert.equal(Correspondencia.avaliar({ ...p, tipologia: 'T2+' }, { ...o, tipologia: 'T3' }).pontos, 100);
  assert.ok(Correspondencia.avaliar({ ...p, zonas: 'paco de arcos' }, o).motivos.includes('Na zona pretendida'));
});
