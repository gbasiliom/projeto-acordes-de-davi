import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseLinhaCSV, formatarHorario, formatarMinutos, gerarHorarios,
  normalizarTelefoneContato, gerarConteudoVcf, formatarTelefoneExibicao, formatarDataCurta
} from './utilitarios.mjs';

test('parseLinhaCSV: campos simples e com vírgula entre aspas', () => {
  assert.deepEqual(parseLinhaCSV('nome,telefone,cidade'), ['nome', 'telefone', 'cidade']);
  assert.deepEqual(
    parseLinhaCSV('Maria,"Possuí violão, bateria...?",Sim'),
    ['Maria', 'Possuí violão, bateria...?', 'Sim']
  );
  assert.deepEqual(parseLinhaCSV('"disse ""oi""",fim'), ['disse "oi"', 'fim']);
});

test('formatarHorario: grade fixa, cadastro antigo e a combinar', () => {
  assert.equal(formatarHorario({ dia: 'Sexta-feira', horarioLabel: '18:00 - 18:40' }), 'Sexta-feira · 18:00 - 18:40');
  assert.equal(formatarHorario({ data: '2026-01-10', horario: '09:00' }), '2026-01-10 às 09:00');
  assert.equal(formatarHorario({}), 'A combinar');
});

test('formatarMinutos e gerarHorarios: blocos de 40 min', () => {
  assert.equal(formatarMinutos(0), '00:00');
  assert.equal(formatarMinutos(13 * 60 + 20), '13:20');
  const horarios = gerarHorarios('08:00', '09:20', 40);
  assert.deepEqual(horarios, [
    { value: '08:00', label: '08:00 - 08:40' },
    { value: '08:40', label: '08:40 - 09:20' }
  ]);
  assert.deepEqual(gerarHorarios('08:00', '08:30', 40), []);
});

test('normalizarTelefoneContato: com/sem 55, formatação e inválidos', () => {
  assert.equal(normalizarTelefoneContato('(32) 99999-1234'), '5532999991234');
  assert.equal(normalizarTelefoneContato('5532999991234'), '5532999991234');
  assert.equal(normalizarTelefoneContato('3233334444'), '553233334444');
  assert.equal(normalizarTelefoneContato(''), null);
  assert.equal(normalizarTelefoneContato(null), null);
  assert.equal(normalizarTelefoneContato('123'), '123');
});

test('gerarConteudoVcf: um cartão por contato', () => {
  const vcf = gerarConteudoVcf([
    { nome: 'Maria', telefone: '5532999991234' },
    { nome: 'João', telefone: '5532988885678' }
  ]);
  assert.equal(vcf, [
    'BEGIN:VCARD', 'VERSION:3.0', 'FN:Maria', 'TEL;TYPE=CELL:+5532999991234', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:3.0', 'FN:João', 'TEL;TYPE=CELL:+5532988885678', 'END:VCARD'
  ].join('\n'));
  assert.equal(gerarConteudoVcf([]), '');
});

test('formatarTelefoneExibicao: celular, fixo e vazio', () => {
  assert.equal(formatarTelefoneExibicao('5532999991234'), '+55 (32) 99999-1234');
  assert.equal(formatarTelefoneExibicao('3233334444'), '(32) 3333-4444');
  assert.equal(formatarTelefoneExibicao(''), '');
  assert.equal(formatarTelefoneExibicao(null), '');
});

test('formatarDataCurta: data válida, vazia e inválida', () => {
  assert.equal(formatarDataCurta('2026-01-10T12:00:00'), '10/01/2026');
  assert.equal(formatarDataCurta(''), 'nunca entrou');
  assert.equal(formatarDataCurta(null), 'nunca entrou');
  assert.equal(formatarDataCurta('não é data'), '—');
});
