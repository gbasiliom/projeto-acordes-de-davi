// Nova regra de cobrança por ciclo de aulas registradas (São Luiz e Igreja Tabernáculo).
//
// Regras confirmadas pela coordenação:
// - Um ciclo fecha quando acumula N aulas REGISTRADAS (presença ou falta), independente
//   das datas da quinzena. São Luiz: N = 2. Tabernáculo: N = 4.
// - Presença é cobrada pelo valor normal da aula.
// - Falta sem justificativa é cobrada pelo valor integral da aula.
// - Falta com justificativa é cobrada em 40% do valor da aula.
// - A cobrança de um ciclo só aparece quando o ciclo fecha (o que estiver aberto não cobra).
// - Duas faltas seguidas sem justificativa bloqueiam o portal do aluno e disparam um
//   e-mail automático. Presença ou falta justificada zera a contagem. Só a coordenação
//   libera o bloqueio; a liberação zera a contagem a partir da data dela.

export const FATOR_FALTA_JUSTIFICADA = 0.4;
export const FALTAS_SEGUIDAS_PARA_BLOQUEIO = 2;

// Configuração por polo. O valor de aula pode ser sobrescrito por aluno (preço combinado).
export const REGRAS_CICLO = {
  saoluiz: { aulasPorCiclo: 2, valorAulaPadrao: 50 },
  penhadococo: { aulasPorCiclo: 4, valorAulaPadrao: 150 } // Igreja Tabernáculo
};

const arredondar = (v) => Math.round(v * 100) / 100;

// Valor cobrado por um registro: presença = aula cheia; falta sem justificativa = aula
// cheia; falta com justificativa = 40% da aula.
export function valorDoRegistro(registro, valorAula) {
  if (registro.presente === true) return arredondar(valorAula);
  const justificada = !!(registro.justificativa || '').trim();
  return justificada
    ? arredondar(valorAula * FATOR_FALTA_JUSTIFICADA)
    : arredondar(valorAula);
}

// registros: [{ data: 'YYYY-MM-DD', presente: boolean, justificativa?: string }]
// Retorna os ciclos fechados (com valor) e o ciclo aberto, se houver.
export function calcularCiclos({ registros, valorAula, aulasPorCiclo }) {
  const ordenados = [...registros].sort((a, b) => a.data.localeCompare(b.data));
  const ciclos = [];
  for (let i = 0; i < ordenados.length; i += aulasPorCiclo) {
    const bloco = ordenados.slice(i, i + aulasPorCiclo);
    const fechado = bloco.length === aulasPorCiclo;
    const itens = bloco.map((r) => ({
      data: r.data,
      tipo: r.presente === true ? 'presenca' : (r.justificativa || '').trim() ? 'falta_justificada' : 'falta_sem_justificativa',
      valor: valorDoRegistro(r, valorAula)
    }));
    ciclos.push({
      numero: ciclos.length + 1,
      datas: bloco.map((r) => r.data),
      itens,
      fechado,
      valor: fechado ? arredondar(itens.reduce((s, it) => s + it.valor, 0)) : 0
    });
  }
  return ciclos;
}

// Conta faltas seguidas sem justificativa, considerando só registros depois de
// `liberadoEm` (data em que a coordenação liberou o bloqueio).
// Retorna:
//  - bloqueado: true enquanto a contagem estiver no limite ou acima
//  - dataAlerta: data da falta que levou a contagem ao limite (para disparar o e-mail uma vez)
export function analisarFaltasSeguidas({ registros, liberadoEm = null }) {
  const ordenados = [...registros]
    .filter((r) => !liberadoEm || r.data > liberadoEm)
    .sort((a, b) => a.data.localeCompare(b.data));

  let sequencia = 0;
  let dataAlerta = null;
  for (const r of ordenados) {
    const faltaSemJustificativa = r.presente !== true && !(r.justificativa || '').trim();
    if (faltaSemJustificativa) {
      sequencia += 1;
      if (sequencia === FALTAS_SEGUIDAS_PARA_BLOQUEIO) dataAlerta = r.data;
    } else {
      sequencia = 0;
      dataAlerta = null;
    }
  }

  return {
    sequencia,
    bloqueado: sequencia >= FALTAS_SEGUIDAS_PARA_BLOQUEIO,
    dataAlerta: sequencia >= FALTAS_SEGUIDAS_PARA_BLOQUEIO ? dataAlerta : null
  };
}
