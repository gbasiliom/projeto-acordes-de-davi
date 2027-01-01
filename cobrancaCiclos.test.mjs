import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularCiclos, analisarFaltasSeguidas, valorDoRegistro, REGRAS_CICLO } from './cobrancaCiclos.mjs';

const pres = (data) => ({ data, presente: true });
const falta = (data) => ({ data, presente: false, justificativa: '' });
const faltaJust = (data, texto = 'atestado') => ({ data, presente: false, justificativa: texto });

const SL = REGRAS_CICLO.saoluiz;
const TAB = REGRAS_CICLO.penhadococo;

test('São Luiz: 2 presenças = R$ 100', () => {
  const [c] = calcularCiclos({ registros: [pres('2027-01-01'), pres('2027-01-08')], valorAula: SL.valorAulaPadrao, aulasPorCiclo: SL.aulasPorCiclo });
  assert.equal(c.fechado, true);
  assert.equal(c.valor, 100);
});

test('São Luiz: 1 presença + 1 falta sem justificativa = R$ 100', () => {
  const [c] = calcularCiclos({ registros: [pres('2027-01-01'), falta('2027-01-08')], valorAula: 50, aulasPorCiclo: 2 });
  assert.equal(c.valor, 100);
});

test('São Luiz: 1 presença + 1 falta com justificativa = R$ 70', () => {
  const [c] = calcularCiclos({ registros: [pres('2027-01-01'), faltaJust('2027-01-08')], valorAula: 50, aulasPorCiclo: 2 });
  assert.equal(c.valor, 70);
});

test('São Luiz: 2 faltas sem justificativa = R$ 100 (cada falta vale uma aula, R$ 50)', () => {
  const [c] = calcularCiclos({ registros: [falta('2027-01-01'), falta('2027-01-08')], valorAula: 50, aulasPorCiclo: 2 });
  assert.equal(c.valor, 100);
});

test('Preço combinado segue a mesma regra: R$ 25 com falta justificada = R$ 35', () => {
  const [c] = calcularCiclos({ registros: [pres('2027-01-01'), faltaJust('2027-01-08')], valorAula: 25, aulasPorCiclo: 2 });
  assert.equal(c.valor, 35);
});

test('Ciclo aberto não cobra nada', () => {
  const [c] = calcularCiclos({ registros: [pres('2027-01-01')], valorAula: 50, aulasPorCiclo: 2 });
  assert.equal(c.fechado, false);
  assert.equal(c.valor, 0);
});

test('Registros fora de ordem são ordenados antes de formar o ciclo', () => {
  const [c] = calcularCiclos({ registros: [faltaJust('2027-01-08'), pres('2027-01-01')], valorAula: 50, aulasPorCiclo: 2 });
  assert.deepEqual(c.datas, ['2027-01-01', '2027-01-08']);
  assert.equal(c.valor, 70);
});

test('Tabernáculo: 4 presenças = R$ 600', () => {
  const regs = ['01', '08', '15', '22'].map((d) => pres(`2027-01-${d}`));
  const [c] = calcularCiclos({ registros: regs, valorAula: TAB.valorAulaPadrao, aulasPorCiclo: TAB.aulasPorCiclo });
  assert.equal(c.valor, 600);
});

test('Tabernáculo: 3 presenças + 1 falta com justificativa = R$ 510', () => {
  const regs = [pres('2027-01-01'), pres('2027-01-08'), pres('2027-01-15'), faltaJust('2027-01-22')];
  const [c] = calcularCiclos({ registros: regs, valorAula: 150, aulasPorCiclo: 4 });
  assert.equal(c.valor, 510);
});

test('Valor de um registro: falta sem justificativa é integral, com justificativa é 40%', () => {
  assert.equal(valorDoRegistro(falta('2027-01-01'), 150), 150);
  assert.equal(valorDoRegistro(faltaJust('2027-01-01'), 150), 60);
  assert.equal(valorDoRegistro(pres('2027-01-01'), 150), 150);
});

test('Duas faltas seguidas sem justificativa bloqueiam e marcam a data do alerta', () => {
  const r = analisarFaltasSeguidas({ registros: [falta('2027-01-01'), falta('2027-01-08')] });
  assert.equal(r.sequencia, 2);
  assert.equal(r.bloqueado, true);
  assert.equal(r.dataAlerta, '2027-01-08');
});

test('Uma falta sem justificativa sozinha não bloqueia', () => {
  const r = analisarFaltasSeguidas({ registros: [falta('2027-01-01')] });
  assert.equal(r.bloqueado, false);
  assert.equal(r.dataAlerta, null);
});

test('Presença entre duas faltas zera a contagem', () => {
  const r = analisarFaltasSeguidas({ registros: [falta('2027-01-01'), pres('2027-01-08'), falta('2027-01-15')] });
  assert.equal(r.sequencia, 1);
  assert.equal(r.bloqueado, false);
});

test('Falta justificada entre duas faltas zera a contagem', () => {
  const r = analisarFaltasSeguidas({ registros: [falta('2027-01-01'), faltaJust('2027-01-08'), falta('2027-01-15')] });
  assert.equal(r.sequencia, 1);
  assert.equal(r.bloqueado, false);
});

test('Liberação pela coordenação zera a contagem a partir da data dela', () => {
  const regs = [falta('2027-01-01'), falta('2027-01-08'), falta('2027-01-15')];
  const antes = analisarFaltasSeguidas({ registros: regs });
  assert.equal(antes.bloqueado, true);
  const depois = analisarFaltasSeguidas({ registros: regs, liberadoEm: '2027-01-08' });
  assert.equal(depois.sequencia, 1);
  assert.equal(depois.bloqueado, false);
});
