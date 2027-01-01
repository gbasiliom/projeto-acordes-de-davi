import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizarTexto, gerarDatasDaTurma, blocosDeQuinzena,
  calcularCobrancasPorChamada, valorSugeridoRecibo, REGRAS_COBRANCA
} from './regras.mjs';

test('normalizarTexto remove acento, espaço e pontuação', () => {
  assert.equal(normalizarTexto('São Luiz '), 'saoluiz');
  assert.equal(normalizarTexto('Penha do Côco'), 'penhadococo');
});

test('gerarDatasDaTurma: semanal a partir do início', () => {
  // 2026-01-05 é segunda; turma de quarta -> primeira aula 2026-01-07
  const datas = gerarDatasDaTurma({ dia: 'Quarta-feira' }, '2026-01-05');
  assert.equal(datas[0], '2026-01-07');
  assert.equal(datas[1], '2026-01-14');
});

test('gerarDatasDaTurma: quinzenal Semana B desloca 7 dias', () => {
  const a = gerarDatasDaTurma({ dia: 'Sábado (Quinzenal - Semana A)' }, '2026-01-05');
  const b = gerarDatasDaTurma({ dia: 'Sábado (Quinzenal - Semana B)' }, '2026-01-05');
  assert.equal(a[0], '2026-01-10');
  assert.equal(b[0], '2026-01-17');
  assert.equal(a[1], '2026-01-24');
});

test('gerarDatasDaTurma: dia não reconhecido ou sem início retorna vazio', () => {
  assert.deepEqual(gerarDatasDaTurma({ dia: 'quando der' }, '2026-01-05'), []);
  assert.deepEqual(gerarDatasDaTurma({ dia: 'Sábado' }, ''), []);
});

test('blocosDeQuinzena agrupa em blocos de 15 dias', () => {
  const blocos = blocosDeQuinzena(['2026-01-01', '2026-01-10', '2026-01-20']);
  assert.equal(blocos.length, 2);
  assert.deepEqual(blocos[0].datas, ['2026-01-01', '2026-01-10']);
  assert.equal(blocos[0].fim, '2026-01-15');
});

const nomePolo = (id) => id;
const presenca = (agendamentoId, local, data) => ({ agendamentoId, local, data, presente: true });

test('cobrança matafria: aparece a cada 5 presenças, R$ 150', () => {
  const agendamentos = [{ id: 'a1', nome: 'Aluno', local: 'matafria' }];
  const datas = ['2026-01-03','2026-01-10','2026-01-17','2026-01-24','2026-01-31'];
  const quatro = calcularCobrancasPorChamada({ agendamentos, presencas: datas.slice(0,4).map(d=>presenca('a1','matafria',d)), pagas: {}, nomePolo });
  assert.equal(quatro.length, 0);
  const cinco = calcularCobrancasPorChamada({ agendamentos, presencas: datas.map(d=>presenca('a1','matafria',d)), pagas: {}, nomePolo });
  assert.equal(cinco.length, 1);
  assert.equal(cinco[0].valor, 150);
  assert.equal(cinco[0].vencimento, '2026-01-31');
});

test('cobrança tabernáculo: ciclo de 4 aulas registradas por aluno, R$ 600 no fechamento', () => {
  const agendamentos = [{ id: 'a1', nome: 'Aluno', local: 'penhadococo' }];
  const datas = ['2026-01-03','2026-01-10','2026-01-17','2026-01-24'];
  const lista = calcularCobrancasPorChamada({ agendamentos, presencas: datas.map(d=>presenca('a1','penhadococo',d)), pagas: {}, nomePolo });
  assert.equal(lista.length, 1);
  assert.equal(lista[0].id, 'ci_a1_1');
  assert.equal(lista[0].valor, 600);
});

test('falta não gera cobrança e pago é respeitado', () => {
  const agendamentos = [{ id: 'a1', nome: 'Aluno', local: 'matafria' }];
  const datas = ['2026-01-03','2026-01-10','2026-01-17','2026-01-24','2026-01-31'];
  const presencas = datas.map(d=>presenca('a1','matafria',d));
  presencas[4].presente = false;
  assert.equal(calcularCobrancasPorChamada({ agendamentos, presencas, pagas: {}, nomePolo }).length, 0);
  presencas[4].presente = true;
  const lista = calcularCobrancasPorChamada({ agendamentos, presencas, pagas: { ind_a1_1: true }, nomePolo });
  assert.equal(lista[0].pago, true);
});

test('valorSugeridoRecibo: individual por polo e pacote', () => {
  assert.equal(valorSugeridoRecibo({ tipoPagamento: 'individual' }, { id: 'saoluiz' }, 2), 100);
  assert.equal(valorSugeridoRecibo({ tipoPagamento: 'pacote' }, { id: 'agualimpa' }), 400);
  assert.equal(valorSugeridoRecibo({ tipoPagamento: 'pacote' }, { id: 'polo-novo' }), 300);
});

// --- Conferência de vagas (aba Vagas) ---
import { diagnosticarVagas } from './regras.mjs';

const nomesPolo = { saoluiz: 'São Luiz', matafria: 'Mata Fria / Penha do Côco' };
const diaFake = (a) => a.dia || '';

test('diagnosticarVagas: vaga ocupada sem aluno vai para liberar', () => {
  const r = diagnosticarVagas({
    agendamentos: [],
    vagasOcupadas: ['vaga-saoluiz-violao-Sexta (Quinzenal)-08:00'],
    nomePolo: (id) => nomesPolo[id],
    diaDoAgendamento: diaFake
  });
  assert.equal(r.liberar.length, 1);
  assert.equal(r.liberar[0].polo, 'São Luiz');
  assert.equal(r.ocupar.length, 0);
  assert.equal(r.duplicadas.length, 0);
});

test('diagnosticarVagas: aluno em horário livre vai para ocupar', () => {
  const r = diagnosticarVagas({
    agendamentos: [{ slotId: 'vaga-matafria-bateria-Quarta-feira-07:00', nome: 'Ana', local: 'matafria', instrumento: 'bateria', dia: 'Quarta-feira', horarioLabel: '07:00 - 07:40' }],
    vagasOcupadas: [],
    nomePolo: (id) => nomesPolo[id],
    diaDoAgendamento: diaFake
  });
  assert.equal(r.ocupar.length, 1);
  assert.deepEqual(r.ocupar[0].alunos, ['Ana']);
  assert.equal(r.ocupar[0].polo, 'Mata Fria / Penha do Côco');
  assert.equal(r.liberar.length, 0);
});

test('diagnosticarVagas: aluno em vaga já ocupada não gera nada; dois alunos no mesmo horário viram duplicada', () => {
  const slot = 'vaga-saoluiz-violao-Sexta (Quinzenal)-09:20';
  const r = diagnosticarVagas({
    agendamentos: [
      { slotId: slot, nome: 'Bia', local: 'saoluiz', instrumento: 'violao', dia: 'Sexta (Quinzenal)', horarioLabel: '09:20 - 10:00' },
      { slotId: slot, nome: 'Caio', local: 'saoluiz', instrumento: 'violao', dia: 'Sexta (Quinzenal)', horarioLabel: '09:20 - 10:00' }
    ],
    vagasOcupadas: [slot],
    nomePolo: (id) => nomesPolo[id],
    diaDoAgendamento: diaFake
  });
  assert.equal(r.ocupar.length, 0);
  assert.equal(r.liberar.length, 0);
  assert.equal(r.duplicadas.length, 1);
  assert.deepEqual(r.duplicadas[0].alunos, ['Bia', 'Caio']);
});

// --- Preço combinado em São Luiz: só para os alunos da lista ---
import { valorAulaCobranca, VALOR_AULA_COMBINADO_SAO_LUIZ } from './regras.mjs';

test('São Luiz: aluno da lista paga o preço combinado; os demais pagam R$ 50', () => {
  const agendamentos = [
    { id: 'ag1', nome: 'Davi Lucas Souza Braun', local: 'saoluiz' },
    { id: 'ag2', nome: 'Outro Aluno', local: 'saoluiz' }
  ];
  const datas = ['2026-01-09', '2026-01-16', '2026-01-23'];
  const presencas = [];
  for (const agendamentoId of ['ag1', 'ag2']) {
    for (const data of datas) {
      presencas.push({ agendamentoId, local: 'saoluiz', data, presente: true, uid: 'x' });
    }
  }
  const cobrancas = calcularCobrancasPorChamada({
    agendamentos, presencas, pagas: {}, nomePolo: () => 'São Luiz'
  });
  const somaDo = (nome) => cobrancas.filter((c) => c.nome === nome).reduce((t, c) => t + c.valor, 0);
  // Ciclo de 2 aulas: 3 presenças fecham 1 ciclo; a 3ª aula ainda não cobra.
  assert.equal(somaDo('Davi Lucas Souza Braun'), 25 * 2);
  assert.equal(somaDo('Outro Aluno'), 50 * 2);
});

test('valorAulaCobranca: só São Luiz usa o combinado; outros polos seguem a regra', () => {
  assert.equal(valorAulaCobranca({ local: 'saoluiz', nome: 'Walisom daniel Braun' }, REGRAS_COBRANCA.saoluiz), 30);
  assert.equal(valorAulaCobranca({ local: 'saoluiz', nome: 'Beatriz Eler Miranda Alves' }, REGRAS_COBRANCA.saoluiz), 30);
  assert.equal(valorAulaCobranca({ local: 'matafria', nome: 'Davi Lucas Souza Braun' }, REGRAS_COBRANCA.matafria), 30);
  assert.equal(Object.keys(VALOR_AULA_COMBINADO_SAO_LUIZ).length, 8);
});

// --- Fase 1: valor digitado (Pagamentos) tem prioridade sobre o fixo do polo ---
import { resolverValor, valorAulaPacoteQuinzena } from './regras.mjs';

const pres = (agendamentoId, local, datas) => datas.map((data) => ({ agendamentoId, local, data, presente: true, uid: 'x' }));
const soma = (lista, pred) => lista.filter(pred).reduce((t, c) => t + c.valor, 0);

test('resolverValor: digitado vence; vazio, null ou undefined caem no fixo', () => {
  assert.equal(resolverValor(25, 30), 25);
  assert.equal(resolverValor('40', 30), 40);
  assert.equal(resolverValor('', 30), 30);
  assert.equal(resolverValor(null, 30), 30);
  assert.equal(resolverValor(undefined, 30), 30);
});

test('matafria individual: valor digitado do aluno vale por aula (5 aulas x R$ 25 = R$ 125)', () => {
  const agendamentos = [{ id: 'm1', nome: 'Fulano', local: 'matafria', valorCombinado: 25 }];
  const presencas = pres('m1', 'matafria', ['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09']);
  const c = calcularCobrancasPorChamada({ agendamentos, presencas, pagas: {}, nomePolo: () => 'Mata Fria' });
  assert.equal(c.length, 1);
  assert.equal(c[0].valor, 125);
});

test('são luiz: valor digitado vence a lista fixa de preço combinado', () => {
  const agendamentos = [{ id: 'd1', nome: 'Davi Lucas Souza Braun', local: 'saoluiz', valorCombinado: 40 }];
  const presencas = pres('d1', 'saoluiz', ['2026-01-09', '2026-01-16', '2026-01-23']);
  const c = calcularCobrancasPorChamada({ agendamentos, presencas, pagas: {}, nomePolo: () => 'São Luiz' });
  assert.equal(soma(c, () => true), 40 * 2);
});

test('tabernáculo: valor combinado do aluno vale no lugar dos R$ 150 por aula', () => {
  const agendamentos = [{ id: 'x', nome: 'Aluno', local: 'penhadococo', valorCombinado: 120 }];
  const presencas = pres('x', 'penhadococo', ['2026-01-06', '2026-01-13', '2026-01-20', '2026-01-27']);
  const c = calcularCobrancasPorChamada({ agendamentos, presencas, pagas: {}, nomePolo: () => 'Igreja Tabernáculo' });
  assert.equal(soma(c, () => true), 120 * 4);
});

test('água limpa: pacote digitado de R$ 400/mês vira R$ 200 por aula', () => {
  assert.equal(valorAulaPacoteQuinzena({ valorCombinado: 400 }, { valorAula: 200, aulasPorMes: 2 }), 200);
  assert.equal(valorAulaPacoteQuinzena({}, { valorAula: 200, aulasPorMes: 2 }), 200);
  const igrejas = [{ poloId: 'agualimpa', valorCombinado: 500 }];
  const presencas = pres('x', 'agualimpa', ['2026-01-09', '2026-01-16']);
  const c = calcularCobrancasPorChamada({ agendamentos: [], presencas, pagas: {}, nomePolo: () => 'Água Limpa', igrejas });
  assert.equal(soma(c, () => true), 250 * 2);
});

// --- Fase 2: cada cobrança carrega o id do aluno ou do polo (usado pela aba Pagamentos) ---
test('cobranças carregam agendamentoId/localId do aluno', () => {
  const agendamentos = [{ id: 'm9', nome: 'Ana', local: 'matafria', valorCombinado: 30 }];
  const presencas = pres('m9', 'matafria', ['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09']);
  const ind = calcularCobrancasPorChamada({ agendamentos, presencas, pagas: {}, nomePolo: () => 'Mata Fria' });
  assert.equal(ind[0].agendamentoId, 'm9');
  assert.equal(ind[0].localId, 'matafria');
  const tab = calcularCobrancasPorChamada({ agendamentos: [{ id: 'x', nome: 'Aluno', local: 'penhadococo' }], presencas: pres('x', 'penhadococo', ['2026-01-06', '2026-01-13', '2026-01-20', '2026-01-27']), pagas: {}, nomePolo: () => 'Igreja' });
  assert.equal(tab[0].agendamentoId, 'x');
  assert.equal(tab[0].localId, 'penhadococo');
});

test('ciclo de São Luiz: falta com justificativa entra com 40% e falta sem entra integral', () => {
  const agendamentos = [{ id: 's1', nome: 'Aluno', local: 'saoluiz' }];
  const presencas = [
    { agendamentoId: 's1', local: 'saoluiz', data: '2026-01-09', presente: true },
    { agendamentoId: 's1', local: 'saoluiz', data: '2026-01-16', presente: false, justificativa: 'atestado' }
  ];
  const c = calcularCobrancasPorChamada({ agendamentos, presencas, pagas: {}, nomePolo: () => 'São Luiz' });
  assert.equal(c.length, 1);
  assert.equal(c[0].valor, 70); // 50 (presença) + 20 (falta com justificativa = 40% de 50)
});
