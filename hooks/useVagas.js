import { useState, useMemo } from 'react';
import { diagnosticarVagas } from '../regras.mjs';
import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { db } from '../firebase.js';

// Hook de vagas e seleção de cadastro — extraído do App.jsx (etapa 3 da divisão), sem mudar comportamento:
// estado e handlers deste domínio, recebendo por parâmetro o que vem de fora dele.
export default function useVagas({ INSTRUMENTOS, turmasCadastradas, vagasOcupadas, souAdmin, agendamentos, LOCALIZACOES, diaDoAgendamento }) {
  // --- Assistente de cadastro e agendamento (aluno) ---
  const [poloSelecionado, setPoloSelecionado] = useState('');

  const [instrumentoSelecionado, setInstrumentoSelecionado] = useState('');

  const [vagaSelecionada, setVagaSelecionada] = useState('');

  // Instrumentos que realmente têm turma cadastrada no polo escolhido (grade vem do Firestore agora)
  const instrumentosDoPolo = INSTRUMENTOS.filter(inst =>
    turmasCadastradas.some(t => t.local === poloSelecionado && t.instrumento === inst.id)
  );

  // Todas as vagas (horário a horário) do polo + instrumento escolhidos, já marcando as ocupadas
  const vagasDisponiveis = useMemo(() => {
    const lista = [];
    turmasCadastradas
      .filter(t => t.local === poloSelecionado && t.instrumento === instrumentoSelecionado)
      .forEach(t => {
        (t.horarios || []).forEach(h => {
          const id = `vaga-${t.local}-${t.instrumento}-${t.dia}-${h.value}`;
          lista.push({
            id,
            dia: t.dia,
            horario: h.value,
            horarioLabel: h.label,
            ocupada: vagasOcupadas.includes(id)
          });
        });
      });
    return lista;
  }, [poloSelecionado, instrumentoSelecionado, vagasOcupadas, turmasCadastradas]);

  // Agrupa as vagas por dia, pra exibir em blocos na tela de agendamento
  const vagasPorDia = vagasDisponiveis.reduce((acc, vaga) => {
    if (!acc[vaga.dia]) acc[vaga.dia] = [];
    acc[vaga.dia].push(vaga);
    return acc;
  }, {});

  // Verifica, pra um polo específico, se todas as vagas de todas as turmas dele estão ocupadas.
  const poloEstaLotado = (localId) => {
    const turmasDoLocal = turmasCadastradas.filter(t => t.local === localId);
    if (turmasDoLocal.length === 0) return false;
    return turmasDoLocal.every(t =>
      (t.horarios || []).every(h => {
        const id = `vaga-${t.local}-${t.instrumento}-${t.dia}-${h.value}`;
        return vagasOcupadas.includes(id);
      })
    );
  };

  // Relatório de vagas livres em TODA a grade (todos os polos e instrumentos, não só o
  // que o aluno estiver escolhendo no momento) — é o que alimenta a aba "Vagas" do admin,
  // pra você saber rapidinho onde ainda tem espaço aberto e poder divulgar/oferecer.
  const relatorioVagas = useMemo(() => {
    const porPolo = {};
    let totalVagas = 0;
    let totalLivres = 0;

    turmasCadastradas.forEach((t) => {
      if (!porPolo[t.local]) {
        porPolo[t.local] = { total: 0, livres: 0, porInstrumento: {} };
      }
      if (!porPolo[t.local].porInstrumento[t.instrumento]) {
        porPolo[t.local].porInstrumento[t.instrumento] = { total: 0, livres: 0, vagasLivres: [] };
      }
      const bucketInstrumento = porPolo[t.local].porInstrumento[t.instrumento];

      (t.horarios || []).forEach((h) => {
        const id = `vaga-${t.local}-${t.instrumento}-${t.dia}-${h.value}`;
        const livre = !vagasOcupadas.includes(id);

        totalVagas++;
        porPolo[t.local].total++;
        bucketInstrumento.total++;
        if (livre) {
          totalLivres++;
          porPolo[t.local].livres++;
          bucketInstrumento.livres++;
          bucketInstrumento.vagasLivres.push({ dia: t.dia, horarioLabel: h.label });
        }
      });
    });

    return { porPolo, totalVagas, totalLivres };
  }, [turmasCadastradas, vagasOcupadas]);

  // Conferência das vagas: a lógica pura fica em regras.mjs (diagnosticarVagas), testada.
  const diagnosticoVagas = useMemo(() => (
    souAdmin
      ? diagnosticarVagas({
          agendamentos,
          vagasOcupadas,
          nomePolo: (localId) => LOCALIZACOES.find((p) => p.id === localId)?.nome,
          diaDoAgendamento
        })
      : { liberar: [], ocupar: [], duplicadas: [] }
  ), [agendamentos, vagasOcupadas, souAdmin, turmasCadastradas]);

  const corrigirVagas = async (lista, tipo) => {
    if (lista.length === 0) return;
    const pergunta = tipo === 'liberar'
      ? `Liberar ${lista.length} vaga(s) que estão marcadas como ocupadas mas sem aluno?`
      : `Marcar ${lista.length} vaga(s) como ocupadas (têm aluno, mas estavam livres)?`;
    if (!window.confirm(pergunta)) return;
    try {
      await Promise.all(lista.map((v) => (
        tipo === 'liberar'
          ? deleteDoc(doc(db, 'vagas', v.id))
          : setDoc(doc(db, 'vagas', v.id), { ocupado: true })
      )));
    } catch (err) {
      console.error('Erro ao corrigir vagas:', err);
      alert('Erro ao corrigir as vagas. Tente novamente.');
    }
  };

  return { poloSelecionado, setPoloSelecionado, instrumentoSelecionado, setInstrumentoSelecionado, vagaSelecionada, setVagaSelecionada, instrumentosDoPolo, vagasDisponiveis, vagasPorDia, poloEstaLotado, relatorioVagas, diagnosticoVagas, corrigirVagas };
}
