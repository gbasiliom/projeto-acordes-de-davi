import { useState, useEffect, useMemo } from 'react';
import { updateDoc, doc, setDoc, deleteDoc, addDoc, collection } from 'firebase/firestore';
import { db } from '../firebase.js';
import { paraISO, gerarDatasDaTurma, prazoFaltaAutomaticaPassou } from '../regras.mjs';

// Hook de pauta (presenças/faltas) e avaliações — extraído do App.jsx (etapa 3 da divisão), sem mudar comportamento:
// estado e handlers deste domínio, recebendo por parâmetro o que vem de fora dele.
export default function usePresencasAvaliacoes({ avaliacoesCadastradas, usuario, presencasCadastradas, souAdmin, agendamentos, LOCALIZACOES, diaDoAgendamento }) {
  const [datasSelecionadasPauta, setDatasSelecionadasPauta] = useState({});

  // Filtro de polo na aba Chamada ('todos' ou o id de um polo).
  const [filtroLocalPauta, setFiltroLocalPauta] = useState('todos');

  // Filtro de instrumento na aba Chamada ('todos' ou o id do instrumento).
  const [filtroInstrumentoPauta, setFiltroInstrumentoPauta] = useState('todos');

  const [novaAvaliacao, setNovaAvaliacao] = useState({ data: '', texto: '' });

  const [salvandoAvaliacao, setSalvandoAvaliacao] = useState(false);

  const [avaliacaoEmEdicao, setAvaliacaoEmEdicao] = useState(null); // { id, data, texto } — avaliação sendo editada agora (null = nenhuma)

  const [faltaEmEdicao, setFaltaEmEdicao] = useState(null); // { agendamentoId, dataIso, justificativa } — caixa de justificativa de falta aberta agora (null = nenhuma)

  // --- Aba Avaliações (escolhe o polo, lista de alunos, janela de avaliação por aluno) ---
  const [avaliandoAluno, setAvaliandoAluno] = useState(null); // agendamento sendo avaliado agora (null = nenhum — janela fechada)

  const [poloAvaliacoesFiltro, setPoloAvaliacoesFiltro] = useState('todos');

  const [anotacoesIA, setAnotacoesIA] = useState(''); // anotação rápida do professor, usada pra gerar a avaliação com IA

  const [gerandoComIA, setGerandoComIA] = useState(false);

  const [erroIA, setErroIA] = useState('');

  // Abre a janela de avaliações de um aluno, a partir da aba Avaliações (lista por
  // polo) — mostra só a parte de avaliação, sem os campos de nome/telefone/horário que
  // aparecem no "Editar cadastro".
  const abrirAvaliacoesDoAluno = (item) => {
    setNovaAvaliacao({ data: '', texto: '' });
    setAvaliacaoEmEdicao(null);
    setAnotacoesIA('');
    setErroIA('');
    setAvaliandoAluno(item);
  };

  const fecharAvaliacoesDoAluno = () => {
    setAvaliandoAluno(null);
    setAvaliacaoEmEdicao(null);
    setAnotacoesIA('');
    setErroIA('');
  };

  // Chama a IA (API do Google Gemini, pela função serverless api/avaliacoes/gerar.js) pra
  // sugerir o texto da avaliação — usando a anotação rápida digitada agora e/ou o
  // histórico de avaliações anteriores desse aluno (as 3 mais recentes), o que tiver
  // disponível. Só SUGERE: preenche o campo de texto, mas quem decide se salva (e pode
  // editar à vontade antes) é você — nada é salvo sozinho.
  const gerarAvaliacaoComIA = async () => {
    if (!avaliandoAluno) return;
    setErroIA('');
    setGerandoComIA(true);
    try {
      const historico = avaliacoesCadastradas
        .filter((a) => a.agendamentoId === avaliandoAluno.id)
        .sort((a, b) => (a.data < b.data ? -1 : 1))
        .slice(-3)
        .map((a) => ({ data: a.data, texto: a.texto }));
      const idToken = await usuario.getIdToken();
      const resposta = await fetch('/api/avaliacoes/gerar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({
          nomeAluno: avaliandoAluno.nome,
          instrumento: avaliandoAluno.instrumento,
          anotacoes: anotacoesIA,
          historico
        })
      });
      const dados = await resposta.json();
      if (!resposta.ok) {
        throw new Error(dados?.erro || 'Não foi possível gerar o texto agora.');
      }
      setNovaAvaliacao((atual) => ({ ...atual, data: atual.data || new Date().toISOString().slice(0, 10), texto: dados.texto }));
    } catch (err) {
      console.error('Erro ao gerar avaliação com IA:', err);
      setErroIA(err.message || 'Erro ao gerar o texto com IA. Tente novamente.');
    } finally {
      setGerandoComIA(false);
    }
  };

  const alternarPresenca = async (id, statusAtual) => {
    try {
      await updateDoc(doc(db, 'agendamentos', id), {
        presenca: !statusAtual
      });
    } catch (err) {
      console.error("Erro ao atualizar presença:", err);
    }
  };

  // Marca/desmarca presença de UM aluno em UMA data específica de aula (pauta por
  // data). Guarda o "uid" do aluno no próprio documento de presença — não dá pra usar
  // uma regra do Firestore baseada em "resource.data.uid == auth.uid" sem isso, já que
  // o id do documento (agendamentoId_data) não carrega o uid sozinho.
  const alternarPresencaData = async (agendamento, dataIso, presenteAtual) => {
    const idPresenca = `${agendamento.id}_${dataIso}`;
    try {
      await setDoc(doc(db, 'presencas', idPresenca), {
        agendamentoId: agendamento.id,
        uid: agendamento.uid || null,
        local: agendamento.local || null,
        data: dataIso,
        presente: !presenteAtual,
        marcadoEm: new Date().toISOString()
      });
    } catch (err) {
      console.error('Erro ao marcar presença da data:', err);
      alert('Erro ao marcar a presença dessa data. Tente novamente.');
    }
  };

  // Acha o registro de presença (se algum) de um aluno numa data específica.
  const presencaNaData = (agendamentoId, dataIso) =>
    presencasCadastradas.find(p => p.agendamentoId === agendamentoId && p.data === dataIso);

  // Marca PRESENÇA de um aluno numa data — zera justificativa e a flag "automático"
  // (a partir de agora é um Presente confirmado por alguém, não mais uma falta).
  const marcarPresencaData = async (agendamento, dataIso) => {
    const idPresenca = `${agendamento.id}_${dataIso}`;
    try {
      await setDoc(doc(db, 'presencas', idPresenca), {
        agendamentoId: agendamento.id,
        uid: agendamento.uid || null,
        local: agendamento.local || null,
        data: dataIso,
        presente: true,
        automatico: false,
        justificativa: '',
        marcadoEm: new Date().toISOString()
      });
    } catch (err) {
      console.error('Erro ao marcar presença da data:', err);
      alert('Erro ao marcar a presença dessa data. Tente novamente.');
    }
  };

  // Marca FALTA de um aluno numa data, com justificativa opcional (texto vazio quando
  // não tiver nenhuma) — usada tanto quando o admin marca a falta manualmente (aba
  // Pauta, botão "Falta") quanto pela checagem automática por tempo (automatico=true,
  // sem justificativa, já que nesse caso ninguém informou nada — ver
  // MINUTOS_TOLERANCIA_FALTA_AUTOMATICA, no topo do arquivo).
  const marcarFaltaData = async (agendamento, dataIso, justificativaTexto = '', automatico = false) => {
    const idPresenca = `${agendamento.id}_${dataIso}`;
    try {
      await setDoc(doc(db, 'presencas', idPresenca), {
        agendamentoId: agendamento.id,
        uid: agendamento.uid || null,
        local: agendamento.local || null,
        data: dataIso,
        presente: false,
        automatico: !!automatico,
        justificativa: (justificativaTexto || '').trim(),
        marcadoEm: new Date().toISOString()
      });
    } catch (err) {
      console.error('Erro ao marcar falta da data:', err);
      alert('Erro ao marcar a falta dessa data. Tente novamente.');
    }
  };

  // Remove a marcação de presença/falta de um aluno numa data — volta pro estado "ainda
  // não marcado" (sem nenhum registro), pra quando a chamada foi marcada por engano.
  const removerPresencaData = async (agendamentoId, dataIso) => {
    if (!window.confirm('Remover essa marcação de chamada? Volta pro estado "ainda não marcado".')) return;
    const idPresenca = `${agendamentoId}_${dataIso}`;
    try {
      await deleteDoc(doc(db, 'presencas', idPresenca));
    } catch (err) {
      console.error('Erro ao remover a marcação de chamada:', err);
      alert('Erro ao remover a marcação. Tente novamente.');
    }
  };

  // --- Avaliações de desempenho (nota livre por data, dentro do cadastro do aluno) ---
  const adicionarAvaliacao = async (agendamento, dataIso, texto) => {
    const textoLimpo = (texto || '').trim();
    if (!textoLimpo) return;
    setSalvandoAvaliacao(true);
    try {
      await addDoc(collection(db, 'avaliacoes'), {
        agendamentoId: agendamento.id,
        uid: agendamento.uid || null,
        local: agendamento.local || null,
        data: dataIso || new Date().toISOString().slice(0, 10),
        texto: textoLimpo,
        criadoEm: new Date().toISOString()
      });
      setNovaAvaliacao({ data: '', texto: '' });
    } catch (err) {
      console.error('Erro ao salvar avaliação:', err);
      alert('Erro ao salvar a avaliação. Tente novamente.');
    } finally {
      setSalvandoAvaliacao(false);
    }
  };

  const removerAvaliacao = async (id) => {
    if (!window.confirm('Remover essa avaliação?')) return;
    try {
      await deleteDoc(doc(db, 'avaliacoes', id));
    } catch (err) {
      console.error('Erro ao remover avaliação:', err);
      alert('Erro ao remover a avaliação.');
    }
  };

  const salvarEdicaoAvaliacao = async (id, dataIso, texto) => {
    const textoLimpo = (texto || '').trim();
    if (!textoLimpo) return;
    setSalvandoAvaliacao(true);
    try {
      await updateDoc(doc(db, 'avaliacoes', id), {
        data: dataIso || new Date().toISOString().slice(0, 10),
        texto: textoLimpo,
      });
      setAvaliacaoEmEdicao(null);
    } catch (err) {
      console.error('Erro ao editar avaliação:', err);
      alert('Erro ao salvar a edição da avaliação. Tente novamente.');
    } finally {
      setSalvandoAvaliacao(false);
    }
  };

  // --- Falta automática por tempo (aba Pauta / Chamada) ---
  // Confere a cada 1 minuto (ver "agoraTick" abaixo) se algum aluno tem aula HOJE e já
  // passou mais de MINUTOS_TOLERANCIA_FALTA_AUTOMATICA minutos do horário marcado sem
  // ninguém ter dado a chamada dele (nem Presente, nem Falta) — nesse caso, marca Falta
  // sozinho (sem justificativa, já que ninguém informou nenhuma). Só olha pra aula de
  // HOJE, de propósito: não varre o histórico de dias passados, pra não "inventar" falta
  // de uma aula antiga que nunca teve chamada feita. O admin ainda pode corrigir pra
  // Presente, ou adicionar uma justificativa à falta, normalmente — isso é só o ponto de
  // partida automático. Só roda enquanto alguém (admin) estiver com o site aberto.
  const [agoraTick, setAgoraTick] = useState(Date.now());

  useEffect(() => {
    const intervalo = setInterval(() => setAgoraTick(Date.now()), 60000);
    return () => clearInterval(intervalo);
  }, []);

  const itensFaltaAutomaticaHoje = useMemo(() => {
    if (!souAdmin) return [];
    const hojeIso = paraISO(new Date());
    const pendentes = [];
    agendamentos.forEach((item) => {
      const polo = LOCALIZACOES.find(l => l.id === item.local);
      if (!polo?.dataInicioAulas) return;
      const dia = diaDoAgendamento(item);
      if (!dia) return;
      const datas = gerarDatasDaTurma({ dia }, polo.dataInicioAulas);
      if (!datas.includes(hojeIso)) return;
      const horarioValue = (typeof item.horario === 'object' ? item.horario?.value : item.horario) || '';
      if (!prazoFaltaAutomaticaPassou(hojeIso, horarioValue)) return;
      if (presencaNaData(item.id, hojeIso)) return;
      pendentes.push(item);
    });
    return pendentes;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [souAdmin, agendamentos, presencasCadastradas, LOCALIZACOES, agoraTick]);

  useEffect(() => {
    itensFaltaAutomaticaHoje.forEach((item) => {
      marcarFaltaData(item, paraISO(new Date()), '', true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itensFaltaAutomaticaHoje]);

  return { datasSelecionadasPauta, setDatasSelecionadasPauta, filtroLocalPauta, setFiltroLocalPauta, filtroInstrumentoPauta, setFiltroInstrumentoPauta, novaAvaliacao, setNovaAvaliacao, salvandoAvaliacao, setSalvandoAvaliacao, avaliacaoEmEdicao, setAvaliacaoEmEdicao, faltaEmEdicao, setFaltaEmEdicao, avaliandoAluno, setAvaliandoAluno, poloAvaliacoesFiltro, setPoloAvaliacoesFiltro, anotacoesIA, setAnotacoesIA, gerandoComIA, setGerandoComIA, erroIA, setErroIA, abrirAvaliacoesDoAluno, fecharAvaliacoesDoAluno, gerarAvaliacaoComIA, alternarPresenca, alternarPresencaData, presencaNaData, marcarPresencaData, marcarFaltaData, removerPresencaData, adicionarAvaliacao, removerAvaliacao, salvarEdicaoAvaliacao, agoraTick, setAgoraTick, itensFaltaAutomaticaHoje };
}
