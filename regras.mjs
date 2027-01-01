// Regras puras do Projeto Acordes de Davi: calendário de aulas, vencimentos,
// valores e cobranças por chamada. Extraído do App.jsx sem mudar o comportamento,
// para poder ser testado isoladamente (ver regras.test.mjs).

import { calcularCiclos } from './cobrancaCiclos.mjs';

// (ex: "Wemersom Daniel Braun " -> "wemersomdanielbraun") — usada tanto pra gerar o id
// de um polo novo (mesmo estilo dos ids já usados: saoluiz, matafria, chale) quanto pra
// comparar nome/telefone na hora de detectar cadastros duplicados.
const normalizarTexto = (texto) => (texto || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '');

const slugificarPolo = normalizarTexto;

// --- Geração do calendário de aulas por turma (aba Pauta) ---
// O campo "dia" de uma turma é texto livre (ex: "Sábado (Quinzenal - Semana B)"),
// então em vez de guardar um campo estruturado novo, a gente interpreta esse texto
// (já normalizado, sem acento/espaço) pra descobrir o dia da semana e a cadência.
const DIAS_SEMANA_CHAVES = [
  { chave: 'domingo', indice: 0 },
  { chave: 'segunda', indice: 1 },
  { chave: 'terca', indice: 2 },
  { chave: 'quarta', indice: 3 },
  { chave: 'quinta', indice: 4 },
  { chave: 'sexta', indice: 5 },
  { chave: 'sabado', indice: 6 }
];

// Lê o texto livre de "dia" de uma turma e descobre: o dia da semana (0=domingo
// ... 6=sábado), se é quinzenal, e se é a "Semana A" ou "Semana B" de um par
// quinzenal alternado (usado em Mata Fria). Retorna null se não reconhecer o dia.
const interpretarDiaTurma = (diaTexto) => {
  const normalizado = normalizarTexto(diaTexto);
  const encontrado = DIAS_SEMANA_CHAVES.find(d => normalizado.includes(d.chave));
  if (!encontrado) return null;
  return {
    diaSemana: encontrado.indice,
    quinzenal: normalizado.includes('quinzenal'),
    semanaB: normalizado.includes('semanab')
  };
};

// Converte um "yyyy-mm-dd" em Date à meia-noite NO HORÁRIO LOCAL (evita o problema
// clássico de "new Date('2026-09-17')" cair um dia antes por causa de UTC).
const paraDataLocal = (isoTexto) => {
  if (!isoTexto) return null;
  const partes = isoTexto.split('-').map(Number);
  const [ano, mes, dia] = partes;
  if (!ano || !mes || !dia) return null;
  return new Date(ano, mes - 1, dia);
};

const paraISO = (data) => {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
};

// Soma "meses" a uma data (usado só pra calcular o limite de 5 meses do calendário).
const somarMeses = (data, meses) => new Date(data.getFullYear(), data.getMonth() + meses, data.getDate());

// Gera a lista de datas (yyyy-mm-dd) em que uma turma tem aula, a partir da data de
// início das aulas do polo (campo "dataInicioAulas", definido na aba Horários),
// respeitando dia da semana / quinzenal / Semana A-B, e limitada a no máximo 5
// meses de calendário — pedido explícito do admin, pra não gerar datas pra sempre.
const gerarDatasDaTurma = (turma, dataInicioIso) => {
  const inicio = paraDataLocal(dataInicioIso);
  if (!inicio) return [];
  const interpretado = interpretarDiaTurma(turma?.dia);
  if (!interpretado) return [];

  const limite = somarMeses(inicio, 5);

  // Primeiro dia (a partir do início) que cai no dia da semana certo.
  const primeiraOcorrencia = new Date(inicio);
  while (primeiraOcorrencia.getDay() !== interpretado.diaSemana) {
    primeiraOcorrencia.setDate(primeiraOcorrencia.getDate() + 1);
  }

  let passoDias = 7;
  let primeira = primeiraOcorrencia;
  if (interpretado.quinzenal) {
    passoDias = 14;
    if (interpretado.semanaB) {
      primeira = new Date(primeiraOcorrencia);
      primeira.setDate(primeira.getDate() + 7);
    }
  }

  const datas = [];
  const atual = new Date(primeira);
  while (atual <= limite) {
    datas.push(paraISO(atual));
    atual.setDate(atual.getDate() + passoDias);
  }
  return datas;
};

// --- Cálculo automático de vencimento pro relatório Financeiro (aba "Financeiro") ---
// Não existe campo de "data de vencimento" pra digitar — o vencimento é sempre
// CALCULADO a partir da grade, com duas cadências diferentes combinadas com você:
//   • Pacote (igreja/polo): vence a cada 14 dias (quinzena) contados da "Data de início
//     das aulas" do polo, sem depender do dia da semana de nenhuma turma específica —
//     salvo um polo com um ciclo combinado diferente (ver CICLO_VENCIMENTO_DIAS_POR_POLO;
//     hoje só Penha do Côco/Igreja Tabernáculo, 30 dias).
//   • Individual: vence a cada 5 aulas que realmente estão na grade daquele aluno
//     (reaproveita o gerarDatasDaTurma acima, que já sabe ler "Terça-feira",
//     "Sexta (Quinzenal)" etc.).
// Nos dois casos, a regra de status é a mesma: ainda não chegou a data -> "Pendente"
// (pagamento previsto); a data já chegou/passou e ainda não foi marcado como pago ->
// "Atrasado". Uma conta com "pago" marcado aparece como "Em dia" — e o "vencimento"
// mostrado nesse caso já vira automaticamente o PRÓXIMO ciclo (o parâmetro
// avancarUmCiclo abaixo), pra sempre mostrar a próxima data de pagamento esperada, do
// mesmo jeito, pra todos os polos, sem precisar digitar nada. Isso ainda não guarda um
// histórico de pagamentos por ciclo — se "pago" continuar marcado depois que o próximo
// ciclo também chegar/passar, o relatório volta a tratar esse próximo ciclo como o atual
// (é a mesma limitação de sempre: current chegar/passar sem alguém desmarcar "pago"
// primeiro é o único jeito de saber que já é hora da próxima cobrança de novo).

// Vencimento periódico simples (usado pro pacote/igreja): a cada "passoDias" dias,
// contados de dataInicioIso. Devolve null se o polo ainda não tem data de início
// definida (não dá pra calcular nada sem isso).
// offsetDias desloca a data-âncora antes de calcular os ciclos — usado pelas parcelas
// (ver PARCELAS_POR_POLO): cada parcela recorre a cada 28 dias (mensal), mas a parcela 2
// começa 14 dias depois da parcela 1, então na prática cai uma cobrança a cada quinzena.
// avancarUmCiclo=true pula pro vencimento do ciclo SEGUINTE (usado quando o ciclo atual
// já está marcado como pago, pra mostrar a próxima data de pagamento em vez de nada).
const calcularVencimentoPeriodico = (dataInicioIso, passoDias, offsetDias = 0, avancarUmCiclo = false) => {
  const inicioBase = paraDataLocal(dataInicioIso);
  if (!inicioBase) return null;
  const inicio = new Date(inicioBase);
  if (offsetDias) inicio.setDate(inicio.getDate() + offsetDias);

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const diasDesdeInicio = Math.floor((hoje - inicio) / 86400000);
  const ciclosExtra = avancarUmCiclo ? 1 : 0;

  if (diasDesdeInicio < passoDias) {
    // Ainda não fechou nem o primeiro ciclo — o vencimento mostrado é o primeiro,
    // ainda no futuro (por isso sempre cai em "Pendente").
    const primeiroVencimento = new Date(inicio);
    primeiroVencimento.setDate(primeiroVencimento.getDate() + passoDias * (1 + ciclosExtra));
    return { vencimento: paraISO(primeiroVencimento), passadoAlgum: false };
  }

  const ciclosFechados = Math.floor(diasDesdeInicio / passoDias);
  const vencimentoAtual = new Date(inicio);
  vencimentoAtual.setDate(vencimentoAtual.getDate() + (ciclosFechados + ciclosExtra) * passoDias);
  return { vencimento: paraISO(vencimentoAtual), passadoAlgum: true };
};

// Vencimento por quantidade de aulas (usado pro individual): a cada "cadaQuantasAulas"
// datas reais da turma daquele aluno (gerarDatasDaTurma já limita a 5 meses de
// calendário). Devolve null se não for possível calcular ainda — turma com "dia" não
// reconhecido, polo sem data de início, grade curta demais pra alcançar nem o primeiro
// ciclo dentro desses 5 meses, ou (com avancarUmCiclo) o ciclo seguinte cair fora desse
// limite de 5 meses.
// avancarUmCiclo=true pula pro vencimento do ciclo SEGUINTE — mesma ideia de
// calcularVencimentoPeriodico, usado quando o ciclo atual já está pago.
const calcularVencimentoPorAulas = (turmaFake, dataInicioIso, cadaQuantasAulas, avancarUmCiclo = false) => {
  const datas = gerarDatasDaTurma(turmaFake, dataInicioIso);
  if (datas.length < cadaQuantasAulas) return null;

  const hojeIso = paraISO(new Date());
  const aulasAteHoje = datas.filter(d => d <= hojeIso).length;
  const ciclosExtra = avancarUmCiclo ? 1 : 0;

  if (aulasAteHoje < cadaQuantasAulas) {
    const indiceVencimento = cadaQuantasAulas - 1 + ciclosExtra * cadaQuantasAulas;
    if (indiceVencimento >= datas.length) return null;
    return { vencimento: datas[indiceVencimento], passadoAlgum: false };
  }

  const ciclosFechados = Math.floor(aulasAteHoje / cadaQuantasAulas);
  const indiceVencimento = (ciclosFechados + ciclosExtra) * cadaQuantasAulas - 1;
  if (indiceVencimento >= datas.length) return null;
  return { vencimento: datas[indiceVencimento], passadoAlgum: true };
};

// yyyy-mm-dd -> dd/mm/yyyy (mais os dois pontos do dia da semana), pra exibir no
// seletor de data da Pauta.
const formatarDataCalendario = (isoTexto) => {
  const data = paraDataLocal(isoTexto);
  if (!data) return isoTexto;
  const diasSemanaNomes = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  return `${diasSemanaNomes[data.getDay()]}, ${data.toLocaleDateString('pt-BR')}`;
};

// --- Falta automática por tempo (aba Pauta / Chamada) ---
// Quantos minutos de tolerância depois do horário marcado de uma aula antes do sistema
// considerar que ninguém fez a chamada e marcar Falta sozinho (ver itensFaltaAutomaticaHoje,
// dentro do componente, mais abaixo no arquivo).
const MINUTOS_TOLERANCIA_FALTA_AUTOMATICA = 15;

// Já passou o prazo de tolerância pra marcar falta automática? Só vale pra aula de HOJE
// (dataIso tem que ser igual à data de hoje) — comparando com a hora de verdade do
// dispositivo. horarioValue é o "HH:MM" do início da aula (ex: "08:00").
const prazoFaltaAutomaticaPassou = (dataIso, horarioValue) => {
  const hojeIso = paraISO(new Date());
  if (dataIso !== hojeIso) return false;
  const base = paraDataLocal(dataIso);
  if (!base) return false;
  const [hh, mm] = String(horarioValue || '').split(':').map(Number);
  if (Number.isNaN(hh)) return false;
  base.setHours(hh, Number.isNaN(mm) ? 0 : mm, 0, 0);
  return new Date() > new Date(base.getTime() + MINUTOS_TOLERANCIA_FALTA_AUTOMATICA * 60000);
};


// Valores fixos usados como SUGESTÃO automática ao gerar um recibo (ou no botão "usar
// sugestão" da aba Pagamentos) — o campo de valor sempre fica editável, então isso nunca
// trava um caso fora da regra. Cada polo tem os DOIS valores disponíveis (pacote fechado
// E valor por aula individual), porque alunos de um polo que hoje paga em pacote podem
// passar a pagar individualmente (e vice-versa) — o "Tipo" de cada aluno, na aba
// Pagamentos, decide qual dos dois valores é sugerido.
// Fonte: "Planejamento Financeiro das Aulas de Música por Polo" (Google Docs).

// Pacote fechado mensal por polo (chave = id do polo) — hoje só Água Limpa e Penha do
// Côco (Igreja Tabernáculo) têm esse modelo confirmado no planejamento; os outros (São
// Luís, Chalé) ficam com uma estimativa antiga só pra caso algum aluno deles vire pacote.
const VALOR_PACOTE_POR_POLO = {
  agualimpa: 400,     // Água Limpa (Igreja Assembleia de Deus) — pago em 2x, ver PARCELAS_POR_POLO
  penhadococo: 350,   // Penha do Côco (Igreja Tabernáculo) — integral
  saoluiz: 600,
  chale: 500
};
// Polo pacote que não está no mapa acima (ex: um polo novo criado pela tela) cai aqui.
const VALOR_PACOTE_PADRAO_OUTROS = 300;

// Em quantas parcelas o pacote de cada polo é pago — hoje só Água Limpa (2x, uma a cada
// quinzena; ver calcularVencimentoPeriodico e o relatório Financeiro). Todo polo que não
// está aqui é "integral" (1 parcela só), do jeito que já funcionava antes.
const PARCELAS_POR_POLO = {
  agualimpa: 2
};
const numParcelasDoPolo = (poloId) => PARCELAS_POR_POLO[poloId] || 1;

// A cada quantos dias vence o pagamento do pacote (contados da "Data de início das
// aulas" do polo, aba Horários) — só vale pra polo SEM parcelas (numParcelasDoPolo <= 1).
// Todo polo que não está aqui cai no padrão de sempre, 14 dias (quinzena). Penha do Côco
// (Igreja Tabernáculo) foi combinado em 30 dias (mensal).
const CICLO_VENCIMENTO_DIAS_POR_POLO = {
  penhadococo: 30
};
const cicloVencimentoDiasDoPolo = (poloId) => CICLO_VENCIMENTO_DIAS_POR_POLO[poloId] || 14;

// Aluno INDIVIDUAL normalmente vence a cada 5 aulas da própria grade (ver
// calcularVencimentoPorAulas, embaixo). Mas em alguns polos foi combinado cobrar o
// individual no mesmo ciclo do pacote/igreja desse polo (a cada 14 dias/quinzena,
// contados da "Data de início das aulas" — igual cicloVencimentoDiasDoPolo acima): São
// Luiz e Chalé. Mata Fria/Penha do Côco (polo "matafria") continua no padrão de sempre,
// a cada 5 aulas — por isso não entra nessa lista.
const POLOS_INDIVIDUAL_CICLO_QUINZENAL = ['saoluiz', 'chale'];
const individualUsaCicloDoPolo = (poloId) => POLOS_INDIVIDUAL_CICLO_QUINZENAL.includes(poloId);

// Valor por aula, pra quando o aluno paga individualmente (fora do pacote da igreja).
// São Luís, Chalé e Mata Fria vêm direto do planejamento (tabela confirmada em 15/09).
const VALOR_AULA_POR_POLO = {
  saoluiz: 50,  // R$30 aula-base + R$20 deslocamento/alimentação (36km cada trecho)
  chale: 40,
  matafria: 30  // sem custo de deslocamento — professor mora na comunidade
};
// Polo individual que não está no mapa acima (ex: Água Limpa/Penha do Côco, que hoje só
// têm valor de pacote definido — ou um polo novo criado pela tela) cai aqui.
const VALOR_AULA_INDIVIDUAL_PADRAO = 25;

// --- Cobranças por chamada (regras combinadas por polo) ---
// Cada polo tem uma regra fixa. A cobrança nasce das presenças marcadas na chamada
// (presente = true). Falta não gera cobrança.
//   • matafria (individual): R$ 30 por aula; a cobrança do aluno aparece ao marcar a
//     5ª presença dele e a cada 5 presenças seguintes (5 × R$ 30 = R$ 150).
//   • saoluiz (individual): R$ 50 por aula; cobrança por quinzena — as presenças do aluno
//     são agrupadas em blocos de 15 dias a partir da 1ª presença dele. O bloco aparece
//     quando termina.
//   • penhadococo (pacote, Igreja Tabernáculo): R$ 600 por mês, 4 aulas por mês. A
//     cobrança aparece quando a 4ª aula do mês é marcada no polo (conta aulas distintas
//     por data, não por aluno).
//   • agualimpa (pacote, Água Limpa): R$ 200 por aula; cobrança por quinzena — cada aula
//     do polo com presença vale R$ 200 e aparece quando a quinzena termina.
const REGRAS_COBRANCA = {
  matafria: { modelo: 'individual_aulas', valorAula: 30, aulasPorCobranca: 5 },
  // São Luiz e Igreja Tabernáculo: ciclo por aulas REGISTRADAS (presença ou falta), por aluno.
  // Regra em cobrancaCiclos.mjs: presença e falta sem justificativa valem a aula; falta com
  // justificativa vale 40%.
  saoluiz: { modelo: 'ciclo_registro', valorAula: 50, aulasPorCiclo: 2 },
  penhadococo: { modelo: 'ciclo_registro', valorAula: 150, aulasPorCiclo: 4 },
  agualimpa: { modelo: 'pacote_quinzena', valorAula: 200 }
};

// Preço combinado individual em São Luiz (acordado com estes alunos, diferente dos R$ 50
// do polo). Só estes nomes usam o valor combinado na cobrança por chamada; os demais
// alunos de São Luiz continuam com R$ 50. A chave é o nome normalizado (sem acento,
// espaço ou pontuação) — se o nome cadastrado for diferente, o aluno volta ao padrão.
const VALOR_AULA_COMBINADO_SAO_LUIZ = {
  davilucassouzabraun: 25,
  victorgabrieldesouzabraun: 25,
  anajuliabraunjoi: 25,
  luzmariabraunjoi: 25,
  elioenaialvesmiranda: 30,
  wemersomdanielbraun: 30,
  walisomdanielbraun: 30,
  beatrizelermirandaalves: 30
};

// Regra de valor: o que foi digitado na aba Pagamentos tem prioridade; se estiver vazio,
// vale o valor fixo do polo. "Vazio" = null, undefined ou texto em branco.
const resolverValor = (digitado, fixo) => {
  if (digitado === null || digitado === undefined || digitado === '') return fixo;
  const n = Number(digitado);
  return Number.isFinite(n) ? n : fixo;
};

// Valor por aula que vale para a cobrança individual deste agendamento. Ordem:
// 1) valor combinado digitado no cadastro do aluno (aba Pagamentos, por aula);
// 2) preço combinado fixo de São Luiz para os alunos da lista;
// 3) valor padrão do polo.
const valorAulaCobranca = (ag, regra) => {
  const combinadoLista = ag.local === 'saoluiz' ? VALOR_AULA_COMBINADO_SAO_LUIZ[normalizarTexto(ag.nome)] : undefined;
  return resolverValor(ag.valorCombinado, combinadoLista ?? regra.valorAula);
};

// Valor por aula de um pacote de quinzena (Água Limpa). O valor digitado no pacote é
// mensal e vem dividido pelo número de aulas do mês; sem digitado, vale o valor do polo.
const valorAulaPacoteQuinzena = (igreja, regra) => {
  const aulasNoMes = regra.aulasPorMes ?? 2;
  const digitado = igreja?.valorCombinado;
  if (digitado === null || digitado === undefined || digitado === '') return regra.valorAula;
  return Number(digitado) / aulasNoMes;
};

const DIA_MS = 86400000;
const diasEntreIso = (ancoraIso, iso) => Math.round((paraDataLocal(iso) - paraDataLocal(ancoraIso)) / DIA_MS);
const somarDiasIso = (iso, n) => { const d = paraDataLocal(iso); d.setDate(d.getDate() + n); return paraISO(d); };
const dataBrIso = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('pt-BR') : '—');

// "2026-10" -> "11/2026" (mês seguinte, pra mostrar o próximo pagamento do pacote mensal).
const proximoMesIso = (mesIso) => {
  const [ano, mes] = mesIso.split('-').map(Number);
  const d = new Date(ano, mes, 1);
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

// Agrupa datas (yyyy-mm-dd, já ordenadas) em blocos de 15 dias a partir da 1ª.
// Devolve [{ indice, inicio, fim, datas }] — só blocos com pelo menos uma data.
const blocosDeQuinzena = (datasOrdenadas) => {
  if (datasOrdenadas.length === 0) return [];
  const ancora = datasOrdenadas[0];
  const mapa = new Map();
  datasOrdenadas.forEach((d) => {
    const indice = Math.floor(diasEntreIso(ancora, d) / 15);
    if (!mapa.has(indice)) mapa.set(indice, []);
    mapa.get(indice).push(d);
  });
  return Array.from(mapa.entries()).map(([indice, datas]) => ({
    indice,
    inicio: somarDiasIso(ancora, indice * 15),
    fim: somarDiasIso(ancora, indice * 15 + 14),
    datas
  }));
};

// Lista de cobranças derivada das presenças. pagas = { [idDaCobranca]: true } vindo da
// coleção "cobrancas". nomePolo(localId) devolve o nome do polo pra exibir.
const calcularCobrancasPorChamada = ({ agendamentos, presencas, pagas, nomePolo, igrejas = [] }) => {
  const igrejaDoPolo = (localId) => igrejas.find((i) => i.poloId === localId);
  const lista = [];
  const adicionar = (c) => lista.push({ ...c, pago: !!pagas[c.id] });
  const hoje = paraISO(new Date());
  const agPorId = new Map(agendamentos.map((a) => [a.id, a]));
  const presentes = presencas.filter((p) => p.presente === true && p.data && REGRAS_COBRANCA[p.local]);

  // ---- Individual: por aluno ----
  const porAluno = new Map();
  presentes
    .filter((p) => REGRAS_COBRANCA[p.local].modelo.startsWith('individual'))
    .forEach((p) => {
      if (!porAluno.has(p.agendamentoId)) porAluno.set(p.agendamentoId, new Set());
      porAluno.get(p.agendamentoId).add(p.data);
    });

  porAluno.forEach((setDatas, agId) => {
    const ag = agPorId.get(agId);
    if (!ag) return;
    const regra = REGRAS_COBRANCA[ag.local];
    const datas = Array.from(setDatas).sort();
    const nome = ag.nome || '(sem nome)';
    const local = nomePolo(ag.local);

    if (regra.modelo === 'individual_aulas') {
      const n = regra.aulasPorCobranca;
      for (let k = 0; (k + 1) * n <= datas.length; k++) {
        adicionar({
          id: `ind_${agId}_${k + 1}`,
          tipo: 'individual',
          agendamentoId: agId,
          localId: ag.local,
          nome,
          local,
          valor: n * valorAulaCobranca(ag, regra),
          periodo: `aulas ${k * n + 1} a ${(k + 1) * n}`,
          vencimento: datas[(k + 1) * n - 1],
          proximo: `próxima cobrança na ${(k + 2) * n}ª aula (faltam ${Math.max(0, (k + 2) * n - datas.length)})`
        });
      }
    } else {
      blocosDeQuinzena(datas).forEach((b) => {
        if (hoje < b.fim) return;
        adicionar({
          id: `qz_${agId}_${b.indice}`,
          tipo: 'individual',
          agendamentoId: agId,
          localId: ag.local,
          nome,
          local,
          valor: b.datas.length * valorAulaCobranca(ag, regra),
          periodo: `${dataBrIso(b.inicio)} a ${dataBrIso(b.fim)} · ${b.datas.length} aula(s)`,
          vencimento: b.fim,
          proximo: `quinzena que termina em ${dataBrIso(somarDiasIso(b.fim, 15))}`
        });
      });
    }
  });

  // ---- Ciclo por aulas registradas (São Luiz, Tabernáculo): por aluno ----
  // Conta presenças E faltas. Só cobra ciclo fechado; presença vale a aula, falta vale a
  // aula (sem justificativa) ou 40% (com justificativa). Ver cobrancaCiclos.mjs.
  const registrosPorAluno = new Map();
  presencas
    .filter((p) => p.data && REGRAS_COBRANCA[p.local]?.modelo === 'ciclo_registro')
    .forEach((p) => {
      if (!registrosPorAluno.has(p.agendamentoId)) registrosPorAluno.set(p.agendamentoId, []);
      registrosPorAluno.get(p.agendamentoId).push({ data: p.data, presente: p.presente === true, justificativa: p.justificativa || '' });
    });

  registrosPorAluno.forEach((registros, agId) => {
    const ag = agPorId.get(agId);
    if (!ag) return;
    const regra = REGRAS_COBRANCA[ag.local];
    const nome = ag.nome || '(sem nome)';
    const local = nomePolo(ag.local);
    const ciclos = calcularCiclos({ registros, valorAula: Number(valorAulaCobranca(ag, regra)), aulasPorCiclo: regra.aulasPorCiclo });
    ciclos.filter((c) => c.fechado).forEach((c) => {
      const primeira = c.datas[0];
      const ultima = c.datas[c.datas.length - 1];
      adicionar({
        id: `ci_${agId}_${c.numero}`,
        tipo: 'individual',
        agendamentoId: agId,
        localId: ag.local,
        nome,
        local,
        valor: c.valor,
        itens: c.itens,
        periodo: `${dataBrIso(primeira)} a ${dataBrIso(ultima)} · ${c.datas.length} aula(s)`,
        vencimento: ultima,
        proximo: `próximo ciclo: ${regra.aulasPorCiclo} aulas registradas`
      });
    });
  });

  // ---- Pacote: por polo (aulas distintas por data) ----
  const datasPorPolo = new Map();
  presentes
    .filter((p) => REGRAS_COBRANCA[p.local].modelo.startsWith('pacote'))
    .forEach((p) => {
      if (!datasPorPolo.has(p.local)) datasPorPolo.set(p.local, new Set());
      datasPorPolo.get(p.local).add(p.data);
    });

  datasPorPolo.forEach((setDatas, localId) => {
    const regra = REGRAS_COBRANCA[localId];
    const datas = Array.from(setDatas).sort();
    const nome = nomePolo(localId);

    if (regra.modelo === 'pacote_mensal') {
      const porMes = new Map();
      datas.forEach((d) => {
        const mes = d.slice(0, 7);
        if (!porMes.has(mes)) porMes.set(mes, []);
        porMes.get(mes).push(d);
      });
      porMes.forEach((datasDoMes, mes) => {
        if (datasDoMes.length < regra.aulasPorMes) return;
        adicionar({
          id: `pm_${localId}_${mes}`,
          tipo: 'pacote',
          poloId: localId,
          localId,
          nome,
          local: nome,
          valor: resolverValor(igrejaDoPolo(localId)?.valorCombinado, regra.valorMensal),
          periodo: `${mes.slice(5, 7)}/${mes.slice(0, 4)} · ${regra.aulasPorMes} aulas`,
          vencimento: datasDoMes[regra.aulasPorMes - 1],
          proximo: `após a ${regra.aulasPorMes}ª aula de ${proximoMesIso(mes)}`
        });
      });
    } else {
      blocosDeQuinzena(datas).forEach((b) => {
        if (hoje < b.fim) return;
        adicionar({
          id: `pq_${localId}_${b.indice}`,
          tipo: 'pacote',
          poloId: localId,
          localId,
          nome,
          local: nome,
          valor: b.datas.length * valorAulaPacoteQuinzena(igrejaDoPolo(localId), regra),
          periodo: `${dataBrIso(b.inicio)} a ${dataBrIso(b.fim)} · ${b.datas.length} aula(s)`,
          vencimento: b.fim,
          proximo: `quinzena que termina em ${dataBrIso(somarDiasIso(b.fim, 15))}`
        });
      });
    }
  });

  return lista.sort((a, b) => (a.vencimento || '').localeCompare(b.vencimento || '') || (a.nome || '').localeCompare(b.nome || ''));
};

// Sugere o valor do recibo: individual = valor da aula (por polo) x quantidade de aulas;
// pacote = valor fechado do polo (com fallback pro valor padrão de outros polos).
const valorSugeridoRecibo = (item, polo, quantidadeAulas = 1) => {
  if (item?.tipoPagamento === 'individual') {
    const valorAula = (polo && VALOR_AULA_POR_POLO[polo.id] != null) ? VALOR_AULA_POR_POLO[polo.id] : VALOR_AULA_INDIVIDUAL_PADRAO;
    return valorAula * quantidadeAulas;
  }
  if (polo && VALOR_PACOTE_POR_POLO[polo.id] != null) {
    return VALOR_PACOTE_POR_POLO[polo.id];
  }
  return VALOR_PACOTE_PADRAO_OUTROS;
};

const formatarBRL = (valor) => (Number(valor) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// Conferência das vagas (aba Vagas, só admin). Compara as vagas marcadas como ocupadas
// com os cadastros reais de agendamentos:
//  • liberar: vaga marcada como ocupada, mas nenhum aluno está nela;
//  • ocupar: aluno cadastrado num horário que não está marcado como ocupado;
//  • duplicadas: dois cadastros no mesmo horário (só aviso — quem decide é o admin).
// nomePolo(localId) devolve o nome do polo; diaDoAgendamento(item) devolve o texto do dia.
export function diagnosticarVagas({ agendamentos = [], vagasOcupadas = [], nomePolo = () => undefined, diaDoAgendamento = () => '' } = {}) {
  const ocupadasSet = new Set(vagasOcupadas);
  const alunosPorSlot = new Map();
  agendamentos.forEach((a) => {
    if (!a.slotId) return;
    if (!alunosPorSlot.has(a.slotId)) alunosPorSlot.set(a.slotId, []);
    alunosPorSlot.get(a.slotId).push(a);
  });
  const nomeDoPolo = (localId) => nomePolo(localId) || localId || 'Sem polo';
  const descreverSlot = (a) => `${a.instrumento || ''} · ${diaDoAgendamento(a) || 'dia não definido'} · ${a.horarioLabel || a.horario || ''}`;

  const liberar = vagasOcupadas
    .filter((id) => !alunosPorSlot.has(id))
    .map((id) => {
      const localId = id.split('-')[1];
      return { id, polo: nomeDoPolo(localId), descricao: id.replace(/^vaga-/, '').replace(localId + '-', '') };
    });

  const ocupar = [];
  const duplicadas = [];
  alunosPorSlot.forEach((lista, slotId) => {
    const primeiro = lista[0];
    const info = { id: slotId, polo: nomeDoPolo(primeiro.local), descricao: descreverSlot(primeiro), alunos: lista.map((x) => x.nome) };
    if (!ocupadasSet.has(slotId)) ocupar.push(info);
    if (lista.length > 1) duplicadas.push(info);
  });

  const porPolo = (a, b) => a.polo.localeCompare(b.polo) || a.descricao.localeCompare(b.descricao);
  return { liberar: liberar.sort(porPolo), ocupar: ocupar.sort(porPolo), duplicadas: duplicadas.sort(porPolo) };
}

export {
  normalizarTexto,
  slugificarPolo,
  interpretarDiaTurma,
  paraDataLocal,
  paraISO,
  gerarDatasDaTurma,
  calcularVencimentoPeriodico,
  calcularVencimentoPorAulas,
  formatarDataCalendario,
  prazoFaltaAutomaticaPassou,
  VALOR_PACOTE_POR_POLO,
  VALOR_PACOTE_PADRAO_OUTROS,
  numParcelasDoPolo,
  cicloVencimentoDiasDoPolo,
  individualUsaCicloDoPolo,
  VALOR_AULA_POR_POLO,
  VALOR_AULA_INDIVIDUAL_PADRAO,
  REGRAS_COBRANCA,
  blocosDeQuinzena,
  calcularCobrancasPorChamada,
  valorSugeridoRecibo,
  formatarBRL,
  VALOR_AULA_COMBINADO_SAO_LUIZ,
  valorAulaCobranca,
  resolverValor,
  valorAulaPacoteQuinzena,
  CICLO_VENCIMENTO_DIAS_POR_POLO,
  MINUTOS_TOLERANCIA_FALTA_AUTOMATICA,
  PARCELAS_POR_POLO,
  dataBrIso
};
