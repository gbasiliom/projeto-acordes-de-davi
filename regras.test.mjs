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

test('cobrança matafria: aparece após a chamada, agrupada de 5 em 5', () => {
  const agendamentos = [{ id: 'a1', nome: 'Aluno', local: 'matafria' }];
  const datas = ['2026-01-03','2026-01-10','2026-01-17','2026-01-24','2026-01-31'];
  const quatro = calcularCobrancasPorChamada({ agendamentos, presencas: datas.slice(0,4).map(d=>presenca('a1','matafria',d)), pagas: {}, nomePolo });
  assert.equal(quatro.length, 1);
  assert.equal(quatro[0].valor, 120);
  const cinco = calcularCobrancasPorChamada({ agendamentos, presencas: datas.map(d=>presenca('a1','matafria',d)), pagas: {}, nomePolo });
  assert.equal(cinco.length, 1);
  assert.equal(cinco[0].valor, 150);
  assert.equal(cinco[0].vencimento, '2026-01-31');
});

test('cobrança penhadococo: pacote mensal na 4ª aula do mês', () => {
  const agendamentos = [{ id: 'a1', nome: 'Aluno', local: 'penhadococo' }];
  const datas = ['2026-01-03','2026-01-10','2026-01-17','2026-01-24'];
  const lista = calcularCobrancasPorChamada({ agendamentos, presencas: datas.map(d=>presenca('a1','penhadococo',d)), pagas: {}, nomePolo });
  assert.equal(lista.length, 1);
  assert.equal(lista[0].valor, REGRAS_COBRANCA.penhadococo.valorMensal);
});

test('falta não gera cobrança e pago é respeitado', () => {
  const agendamentos = [{ id: 'a1', nome: 'Aluno', local: 'matafria' }];
  const datas = ['2026-01-03','2026-01-10','2026-01-17','2026-01-24','2026-01-31'];
  const presencas = datas.map(d=>presenca('a1','matafria',d));
  presencas[4].presente = false;
  assert.equal(calcularCobrancasPorChamada({ agendamentos, presencas, pagas: {}, nomePolo })[0].valor, 120);
  presencas[4].presente = true;
  const lista = calcularCobrancasPorChamada({ agendamentos, presencas, pagas: { ind_a1_1: true }, nomePolo });
  assert.equal(lista[0].pago, true);
});

test('valorSugeridoRecibo: individual por polo e pacote', () => {
  assert.equal(valorSugeridoRecibo({ tipoPagamento: 'individual' }, { id: 'saoluiz' }, 2), 100);
  assert.equal(valorSugeridoRecibo({ tipoPagamento: 'pacote' }, { id: 'agualimpa' }), 400);
  assert.equal(valorSugeridoRecibo({ tipoPagamento: 'pacote' }, { id: 'penhadococo' }), 600);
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
  assert.equal(somaDo('Davi Lucas Souza Braun'), 25 * 3);
  assert.equal(somaDo('Outro Aluno'), 50 * 3);
});

test('valorAulaCobranca: só São Luiz usa o combinado; outros polos seguem a regra', () => {
  assert.equal(valorAulaCobranca({ local: 'saoluiz', nome: 'Walisom daniel Braun' }, REGRAS_COBRANCA.saoluiz), 30);
  assert.equal(valorAulaCobranca({ local: 'saoluiz', nome: 'Beatriz Eler Miranda Alves' }, REGRAS_COBRANCA.saoluiz), 30);
  assert.equal(valorAulaCobranca({ local: 'matafria', nome: 'Davi Lucas Souza Braun' }, REGRAS_COBRANCA.matafria), 30);
  assert.equal(Object.keys(VALOR_AULA_COMBINADO_SAO_LUIZ).length, 8);
});

test('cobrança agualimpa: R$ 200 por quinzena logo após a aula, sem esperar o fim', () => {
  const agendamentos = [{ id: 'a1', nome: 'Aluno', local: 'agualimpa' }];
  // Data futura: a quinzena ainda não terminou, mas a aula já foi efetivada.
  const lista = calcularCobrancasPorChamada({ agendamentos, presencas: [presenca('a1','agualimpa','2099-01-05')], pagas: {}, nomePolo });
  assert.equal(lista.length, 1);
  assert.equal(lista[0].valor, 200);
  assert.equal(lista[0].vencimento, '2099-01-05');
});

test('cobrança penhadococo: falta justificada ou não conta como aula do pacote', () => {
  const agendamentos = [{ id: 'a1', nome: 'Aluno', local: 'penhadococo' }];
  const datas = ['2026-01-03','2026-01-10','2026-01-17','2026-01-24'];
  // 4 aulas no mês, todas com falta (uma justificada): pacote cobra igual.
  const presencas = datas.map((d, i) => ({ agendamentoId: 'a1', local: 'penhadococo', data: d, presente: false, justificativa: i === 0 ? 'doente' : '' }));
  const lista = calcularCobrancasPorChamada({ agendamentos, presencas, pagas: {}, nomePolo });
  assert.equal(lista.length, 1);
  assert.equal(lista[0].valor, 600);
});

test('cobrança chale: individual R$ 40 por aula, por quinzena', () => {
  const agendamentos = [{ id: 'a1', nome: 'Aluno', local: 'chale' }];
  const datas = ['2026-01-04','2026-01-18'];
  const lista = calcularCobrancasPorChamada({ agendamentos, presencas: datas.map(d=>presenca('a1','chale',d)), pagas: {}, nomePolo });
  assert.equal(lista.reduce((t,c)=>t+c.valor,0), 80);
});

test('valorAulaCombinado do cadastro manda sobre a lista de nomes e o padrão', () => {
  assert.equal(valorAulaCobranca({ local: 'saoluiz', nome: 'Nome Digitado Diferente', valorAulaCombinado: 25 }, REGRAS_COBRANCA.saoluiz), 25);
  assert.equal(valorAulaCobranca({ local: 'chale', nome: 'Aluno', valorAulaCombinado: 35 }, REGRAS_COBRANCA.chale), 35);
  assert.equal(valorSugeridoRecibo({ tipoPagamento: 'individual', valorAulaCombinado: 25 }, { id: 'saoluiz' }, 2), 50);
});

test('cobrança individual quinzena: aparece após a chamada, sem esperar o fim', () => {
  const agendamentos = [{ id: 'a1', nome: 'Aluno', local: 'saoluiz' }];
  const lista = calcularCobrancasPorChamada({ agendamentos, presencas: [presenca('a1','saoluiz','2099-01-05')], pagas: {}, nomePolo });
  assert.equal(lista.length, 1);
  assert.equal(lista[0].valor, 50);
  assert.equal(lista[0].vencimento, '2099-01-05');
});
