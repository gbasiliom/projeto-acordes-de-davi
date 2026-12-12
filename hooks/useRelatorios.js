import { useState, useRef, useMemo } from 'react';
import { REGRAS_COBRANCA, individualUsaCicloDoPolo, calcularVencimentoPeriodico, cicloVencimentoDiasDoPolo, calcularVencimentoPorAulas, numParcelasDoPolo } from '../regras.mjs';

// Hook de relatórios (financeiro, chamada, pagamentos e alunos) — extraído do App.jsx (etapa 3 da divisão), sem mudar comportamento:
// estado e handlers deste domínio, recebendo por parâmetro o que vem de fora dele.
export default function useRelatorios({ agendamentos, LOCALIZACOES, diaDoAgendamento, igrejasCadastradas, turmasCadastradas, presencasCadastradas, despesasCadastradas, metasCadastradas }) {
  // --- Relatórios (aba Relatórios) ---
  const [abaRelatorio, setAbaRelatorio] = useState('financeiro'); // financeiro | chamada | pagamentos | alunos

  const [relatorioMesFiltro, setRelatorioMesFiltro] = useState(new Date().toISOString().slice(0, 7)); // 'YYYY-MM' — usado nos relatórios de Financeiro e Chamada

  const [relatorioPoloFiltro, setRelatorioPoloFiltro] = useState(''); // '' = todos os polos — usado nos 4 relatórios

  const [relatorioInstrumentoFiltro, setRelatorioInstrumentoFiltro] = useState(''); // '' = todos — Chamada, Pagamentos e Geral de Alunos

  const relatorioConteudoRef = useRef(null); // aponta pro cartão do relatório visível agora (só um fica visível por vez)

  // Relatório financeiro (aba "Financeiro") — cruza cada conta (aluno individual ou
  // igreja/pacote) com o vencimento calculado automaticamente (ver comentário grande
  // acima de calcularVencimentoPeriodico) e separa em Pago / Pendente / Atrasado / Sem
  // dados suficientes pra calcular (polo sem "Data de início das aulas" definida, turma
  // com "dia" que o sistema não conseguiu interpretar, ou pacote sem conta de igreja
  // vinculada ainda na aba Igrejas).
  const relatorioFinanceiro = useMemo(() => {
    const linhas = [];

    // Alunos individuais
    agendamentos
      .filter(item => (item.tipoPagamento || 'pacote') === 'individual' && !REGRAS_COBRANCA[item.local])
      .forEach(item => {
        const polo = LOCALIZACOES.find(l => l.id === item.local);
        const valor = Number(item.valorCombinado) || 0;
        let status = 'semDados';
        let vencimento = null;
        let motivo = !polo?.dataInicioAulas
          ? 'Falta definir a "Data de início das aulas" desse polo na aba Horários.'
          : 'A turma desse aluno tem um "dia" que o sistema não conseguiu reconhecer (ou a grade é curta demais pra alcançar a 1ª cobrança dentro de 5 meses).';

        // Mesma lógica de fallback usada no Portal do Aluno: se o agendamento não tem
        // "dia" salvo, busca o dia configurado na aba Horários pra esse local +
        // instrumento + horário, em vez de cair direto em "sem dados suficientes".
        if (item.pago) {
          status = 'pago';
          // Já pagou o ciclo atual — mostra a PRÓXIMA data de pagamento (o ciclo
          // seguinte), em vez de deixar sem nenhuma data.
          if (polo?.dataInicioAulas) {
            const calculo = individualUsaCicloDoPolo(item.local)
              ? calcularVencimentoPeriodico(polo.dataInicioAulas, cicloVencimentoDiasDoPolo(item.local), 0, true)
              : calcularVencimentoPorAulas({ dia: diaDoAgendamento(item) }, polo.dataInicioAulas, 5, true);
            if (calculo) vencimento = calculo.vencimento;
          }
        } else if (polo?.dataInicioAulas) {
          const calculo = individualUsaCicloDoPolo(item.local)
            ? calcularVencimentoPeriodico(polo.dataInicioAulas, cicloVencimentoDiasDoPolo(item.local), 0, false)
            : calcularVencimentoPorAulas({ dia: diaDoAgendamento(item) }, polo.dataInicioAulas, 5);
          if (calculo) {
            vencimento = calculo.vencimento;
            status = calculo.passadoAlgum ? 'atrasado' : 'pendente';
          }
        }

        linhas.push({
          tipo: 'individual',
          nome: item.nome,
          local: polo?.nome || item.local,
          valor,
          vencimento,
          status,
          motivo,
          // Pra aba Financeiro mostrar/gerar o número de controle do recibo (mesmo
          // número que sai no cartão em tela e no e-mail automático) sem duplicar a
          // lógica de "abrir recibo" — reaproveita abrirRecibo com o item original.
          numeroRecibo: item.numeroRecibo || null,
          origem: 'individual',
          itemOriginal: item
        });
      });

    // Pacote/igreja — um item por polo que tenha pelo menos um aluno em pacote,
    // igual à aba Pagamentos já faz (o valor/pago fica no documento da igreja, não no
    // aluno individualmente).
    const polosComPacote = new Set(
      agendamentos
        .filter(item => (item.tipoPagamento || 'pacote') !== 'individual' && !REGRAS_COBRANCA[item.local])
        .map(item => item.local)
    );

    polosComPacote.forEach((localId) => {
      const polo = LOCALIZACOES.find(l => l.id === localId);
      const igrejaDoPolo = igrejasCadastradas.find(i => i.poloId === localId);

      if (!igrejaDoPolo) {
        linhas.push({
          tipo: 'pacote',
          nome: polo?.nome || localId,
          local: polo?.nome || localId,
          valor: 0,
          vencimento: null,
          status: 'semDados',
          motivo: 'Falta criar o acesso dessa igreja na aba Igrejas (é lá que fica o valor combinado e o status de pago).'
        });
        return;
      }

      const numParcelas = numParcelasDoPolo(localId);

      if (numParcelas <= 1) {
        // Comportamento de sempre — 1 conta só por polo, sem regressão.
        const valor = Number(igrejaDoPolo?.valorCombinado) || 0;
        let status = 'semDados';
        let vencimento = null;
        const motivo = 'Falta definir a "Data de início das aulas" desse polo na aba Horários.';

        // Ciclo de vencimento em dias — 14 (quinzena) pra maioria dos polos, mas cada
        // polo pode ter o próprio combinado (ver CICLO_VENCIMENTO_DIAS_POR_POLO — hoje só
        // Penha do Côco/Igreja Tabernáculo, 30 dias).
        const cicloDias = cicloVencimentoDiasDoPolo(localId);
        if (igrejaDoPolo.pago) {
          status = 'pago';
          // Já pagou o ciclo atual — mostra a PRÓXIMA data de pagamento (o ciclo
          // seguinte), em vez de deixar sem nenhuma data.
          if (polo?.dataInicioAulas) {
            const calculo = calcularVencimentoPeriodico(polo.dataInicioAulas, cicloDias, 0, true);
            if (calculo) vencimento = calculo.vencimento;
          }
        } else if (polo?.dataInicioAulas) {
          const calculo = calcularVencimentoPeriodico(polo.dataInicioAulas, cicloDias);
          if (calculo) {
            vencimento = calculo.vencimento;
            status = calculo.passadoAlgum ? 'atrasado' : 'pendente';
          }
        }

        linhas.push({
          tipo: 'pacote',
          nome: igrejaDoPolo.nome || polo?.nome || localId,
          local: polo?.nome || localId,
          valor,
          vencimento,
          status,
          motivo,
          numeroRecibo: igrejaDoPolo.numeroRecibo || null,
          origem: 'igreja',
          itemOriginal: igrejaDoPolo
        });
        return;
      }

      // Pacote dividido em parcelas (ex: Água Limpa, 2x): cada parcela é uma conta
      // independente, com seu próprio valor/status/vencimento. Cada parcela recorre a
      // cada 28 dias (mensal), deslocada (numeroParcela - 1) x 14 dias da 1ª — assim, no
      // total, cai uma cobrança a cada quinzena, como foi combinado.
      for (let n = 1; n <= numParcelas; n++) {
        const valorBrutoParcela = igrejaDoPolo[`parcela${n}Valor`];
        const valor = (valorBrutoParcela != null && valorBrutoParcela !== '')
          ? Number(valorBrutoParcela)
          : (Number(igrejaDoPolo?.valorCombinado) || 0) / numParcelas;
        let status = 'semDados';
        let vencimento = null;
        const motivo = 'Falta definir a "Data de início das aulas" desse polo na aba Horários.';

        // Conta como pago tanto se essa parcela específica foi marcada (parcelaNPago)
        // quanto se o pagamento foi registrado de uma vez só, pelo valor total (o campo
        // "pago" único da igreja, usado no botão de Pix consolidado) — sem isso, quem
        // paga tudo de uma vez pelo Pix nunca via a parcela avançar pra próxima data,
        // mesmo já tendo pago aquele ciclo.
        if (igrejaDoPolo[`parcela${n}Pago`] || igrejaDoPolo.pago) {
          status = 'pago';
          // Já pagou essa parcela — mostra a PRÓXIMA data de pagamento dela (o ciclo
          // seguinte, 28 dias depois), em vez de deixar sem nenhuma data.
          if (polo?.dataInicioAulas) {
            const calculo = calcularVencimentoPeriodico(polo.dataInicioAulas, 28, (n - 1) * 14, true);
            if (calculo) vencimento = calculo.vencimento;
          }
        } else if (polo?.dataInicioAulas) {
          const calculo = calcularVencimentoPeriodico(polo.dataInicioAulas, 28, (n - 1) * 14);
          if (calculo) {
            vencimento = calculo.vencimento;
            status = calculo.passadoAlgum ? 'atrasado' : 'pendente';
          }
        }

        linhas.push({
          tipo: 'pacote',
          nome: `${igrejaDoPolo.nome || polo?.nome || localId} — Parcela ${n}/${numParcelas}`,
          local: polo?.nome || localId,
          valor,
          vencimento,
          status,
          motivo,
          // Cada parcela tem o próprio número de controle (campo "parcelaNNumeroRecibo"),
          // sem botão de "ver recibo" — o pacote dividido não tem uma tela de recibo por
          // parcela hoje, só o número serve pra achar rápido numa planilha/conversa.
          numeroRecibo: igrejaDoPolo[`parcela${n}NumeroRecibo`] || null
        });
      }
    });

    const porStatus = { pago: [], pendente: [], atrasado: [], semDados: [] };
    linhas.forEach((linha) => porStatus[linha.status].push(linha));
    Object.values(porStatus).forEach((lista) => lista.sort((a, b) => (a.vencimento || '').localeCompare(b.vencimento || '')));

    const somaValor = (lista) => lista.reduce((soma, l) => soma + l.valor, 0);

    return {
      pago: { itens: porStatus.pago, total: somaValor(porStatus.pago) },
      pendente: { itens: porStatus.pendente, total: somaValor(porStatus.pendente) },
      atrasado: { itens: porStatus.atrasado, total: somaValor(porStatus.atrasado) },
      semDados: { itens: porStatus.semDados, total: somaValor(porStatus.semDados) }
    };
  }, [agendamentos, igrejasCadastradas, turmasCadastradas]);

  // "Pagamentos": a mesma lista de contas (em dia/pendente/atrasado/sem dados) que já existe
  // na aba Financeiro, só numa lista única (uma linha por conta) com o status junto.
  const relatorioPagamentosFlat = useMemo(() => {
    const rotuloStatus = { pago: 'Em dia', pendente: 'Pendente', atrasado: 'Atrasado', semDados: 'Sem dados' };
    let linhas = [
      ...relatorioFinanceiro.atrasado.itens.map((l) => ({ ...l, statusRotulo: rotuloStatus.atrasado })),
      ...relatorioFinanceiro.pendente.itens.map((l) => ({ ...l, statusRotulo: rotuloStatus.pendente })),
      ...relatorioFinanceiro.pago.itens.map((l) => ({ ...l, statusRotulo: rotuloStatus.pago })),
      ...relatorioFinanceiro.semDados.itens.map((l) => ({ ...l, statusRotulo: rotuloStatus.semDados })),
    ];
    if (relatorioPoloFiltro) {
      const nomePolo = LOCALIZACOES.find((p) => p.id === relatorioPoloFiltro)?.nome || relatorioPoloFiltro;
      linhas = linhas.filter((l) => l.local === nomePolo);
    }
    if (relatorioInstrumentoFiltro) {
      // Pacote/igreja não tem instrumento — com o filtro ligado, mostra só as contas individuais.
      linhas = linhas.filter((l) => l.tipo === 'individual' && l.itemOriginal?.instrumento === relatorioInstrumentoFiltro);
    }
    return linhas;
  }, [relatorioFinanceiro, relatorioPoloFiltro, relatorioInstrumentoFiltro]);

  // "Geral de alunos": cada agendamento com os dados básicos de cadastro, filtrado por polo
  // se um filtro foi escolhido.
  const relatorioGeralAlunos = useMemo(() => {
    return agendamentos
      .filter((item) => !relatorioPoloFiltro || item.local === relatorioPoloFiltro)
      .filter((item) => !relatorioInstrumentoFiltro || item.instrumento === relatorioInstrumentoFiltro)
      .map((item) => {
        const polo = LOCALIZACOES.find((l) => l.id === item.local);
        return {
          id: item.id,
          nome: item.nome || '',
          telefone: item.telefone || '',
          polo: polo?.nome || item.local || '',
          instrumento: item.instrumento || '',
          dia: diaDoAgendamento(item) || '',
          horario: item.horarioLabel || (typeof item.horario === 'object' ? item.horario?.label : item.horario) || '',
          tipoPagamento: (item.tipoPagamento || 'pacote') === 'individual' ? 'Individual' : 'Pacote/Igreja',
          pago: item.pago ? 'Sim' : 'Não',
        };
      })
      // Ordem de horário "pura": compara só o horário (08:00 de qualquer polo vem antes
      // de 08:40 de qualquer polo), sem agrupar por polo antes. Só desempata por dia e,
      // por último, por nome — quando o horário é exatamente igual.
      .sort((a, b) =>
        a.horario.localeCompare(b.horario) ||
        a.dia.localeCompare(b.dia) ||
        a.nome.localeCompare(b.nome)
      );
  }, [agendamentos, relatorioPoloFiltro, relatorioInstrumentoFiltro]);

  // "Chamada/Frequência": agrupa as presenças já registradas (aba Pauta) por aluno, dentro
  // do mês escolhido, contando quantas aulas tiveram chamada feita e em quantas o aluno
  // esteve presente — pra dar o % de frequência.
  const relatorioChamadaAgregado = useMemo(() => {
    const presencasNoFiltro = presencasCadastradas.filter((p) => !relatorioMesFiltro || (p.data || '').startsWith(relatorioMesFiltro));
    const porAgendamento = {};
    presencasNoFiltro.forEach((p) => {
      if (!porAgendamento[p.agendamentoId]) porAgendamento[p.agendamentoId] = { total: 0, presentes: 0 };
      porAgendamento[p.agendamentoId].total += 1;
      if (p.presente) porAgendamento[p.agendamentoId].presentes += 1;
    });
    return Object.entries(porAgendamento)
      .map(([agendamentoId, dados]) => {
        const item = agendamentos.find((a) => a.id === agendamentoId);
        if (!item) return null;
        if (relatorioPoloFiltro && item.local !== relatorioPoloFiltro) return null;
        if (relatorioInstrumentoFiltro && item.instrumento !== relatorioInstrumentoFiltro) return null;
        const polo = LOCALIZACOES.find((l) => l.id === item.local);
        return {
          nome: item.nome || '',
          polo: polo?.nome || item.local || '',
          instrumento: item.instrumento || '',
          aulasComChamada: dados.total,
          presencas: dados.presentes,
          faltas: dados.total - dados.presentes,
          frequenciaPct: dados.total > 0 ? Math.round((dados.presentes / dados.total) * 100) : 0,
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.nome.localeCompare(b.nome));
  }, [presencasCadastradas, agendamentos, relatorioMesFiltro, relatorioPoloFiltro, relatorioInstrumentoFiltro]);

  // "Financeiro": receita de verdade recebida no mês escolhido (soma de quem foi marcado
  // como pago com a data de pagamento dentro desse mês — individual e pacote/igreja,
  // parcela por parcela quando o pacote está dividido), menos as despesas lançadas nesse
  // mês, comparado com a meta cadastrada pra esse polo+mês (aba Financeiro > Metas).
  // Agrupado por polo.
  const relatorioFinanceiroMensal = useMemo(() => {
    const mes = relatorioMesFiltro;
    const porPolo = {};
    const garantirPolo = (poloId) => {
      if (!porPolo[poloId]) {
        const polo = LOCALIZACOES.find((l) => l.id === poloId);
        porPolo[poloId] = { poloId, poloNome: polo?.nome || poloId, receita: 0, despesas: 0, meta: 0 };
      }
      return porPolo[poloId];
    };

    agendamentos
      .filter((item) => (item.tipoPagamento || 'pacote') === 'individual')
      .forEach((item) => {
        if (item.pago && (item.dataPagamento || '').startsWith(mes)) {
          garantirPolo(item.local).receita += Number(item.valorCombinado) || 0;
        }
      });

    igrejasCadastradas.forEach((igreja) => {
      const poloId = igreja.poloId;
      if (!poloId) return;
      const numParcelas = numParcelasDoPolo(poloId);
      if (numParcelas <= 1) {
        if (igreja.pago && (igreja.dataPagamento || '').startsWith(mes)) {
          garantirPolo(poloId).receita += Number(igreja.valorCombinado) || 0;
        }
      } else {
        for (let n = 1; n <= numParcelas; n++) {
          const pagaParcela = !!igreja[`parcela${n}Pago`];
          const dataParcela = igreja[`parcela${n}DataPagamento`] || '';
          if (pagaParcela && dataParcela.startsWith(mes)) {
            const valorBruto = igreja[`parcela${n}Valor`];
            const valor = (valorBruto != null && valorBruto !== '') ? Number(valorBruto) : (Number(igreja.valorCombinado) || 0) / numParcelas;
            garantirPolo(poloId).receita += valor;
          }
        }
      }
    });

    let despesasGerais = 0;
    despesasCadastradas.forEach((d) => {
      if (!(d.data || '').startsWith(mes)) return;
      if (d.poloId) {
        garantirPolo(d.poloId).despesas += Number(d.valor) || 0;
      } else {
        despesasGerais += Number(d.valor) || 0;
      }
    });

    metasCadastradas.forEach((m) => {
      if (m.mes !== mes) return;
      garantirPolo(m.poloId).meta += Number(m.valorMeta) || 0;
    });

    let linhas = Object.values(porPolo);
    if (relatorioPoloFiltro) {
      linhas = linhas.filter((l) => l.poloId === relatorioPoloFiltro);
    }
    linhas = linhas.sort((a, b) => a.poloNome.localeCompare(b.poloNome));

    const totalReceita = linhas.reduce((s, l) => s + l.receita, 0);
    const totalDespesas = linhas.reduce((s, l) => s + l.despesas, 0) + (relatorioPoloFiltro ? 0 : despesasGerais);
    const totalMeta = linhas.reduce((s, l) => s + l.meta, 0);

    return { linhas, despesasGerais, totalReceita, totalDespesas, totalMeta, totalSaldo: totalReceita - totalDespesas };
  }, [agendamentos, igrejasCadastradas, despesasCadastradas, metasCadastradas, relatorioMesFiltro, relatorioPoloFiltro]);

  return { abaRelatorio, setAbaRelatorio, relatorioMesFiltro, setRelatorioMesFiltro, relatorioPoloFiltro, setRelatorioPoloFiltro, relatorioInstrumentoFiltro, setRelatorioInstrumentoFiltro, relatorioConteudoRef, relatorioFinanceiro, relatorioPagamentosFlat, relatorioGeralAlunos, relatorioChamadaAgregado, relatorioFinanceiroMensal };
}
