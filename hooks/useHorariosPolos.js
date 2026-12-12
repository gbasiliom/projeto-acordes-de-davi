import { useState } from 'react';
import { gerarHorarios } from '../utilitarios.mjs';
import { updateDoc, doc, addDoc, collection, deleteDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase.js';
import { GRADE_PADRAO, POLOS_PADRAO, nomeInstrumento, INSTRUMENTOS_PADRAO, FUNCOES_BANDA } from '../constantes.mjs';
import { slugificarPolo, normalizarTexto } from '../regras.mjs';

// Hook de horários, polos, instrumentos e banda — extraído do App.jsx (etapa 3 da divisão), sem mudar comportamento:
// estado e handlers deste domínio, recebendo por parâmetro o que vem de fora dele.
export default function useHorariosPolos({ turmasCadastradas, vagasOcupadas, idsPadrao, polosCadastrados, idsInstrumentosPadrao, instrumentosCadastrados, INSTRUMENTOS, LOCALIZACOES }) {
  // Formulário de "novo integrante" da aba Banda — um rascunho por polo (nome +
  // função), só some/reseta depois de clicar em "Adicionar".
  const [formNovoIntegranteBanda, setFormNovoIntegranteBanda] = useState({});

  // --- Gestão de horários (admin) ---
  const [novaTurma, setNovaTurma] = useState({ local: 'saoluiz', instrumento: 'violao', dia: '', inicio: '', fim: '', duracao: 40 });

  const [erroTurma, setErroTurma] = useState('');

  const [avisoTurma, setAvisoTurma] = useState('');

  const [salvandoTurma, setSalvandoTurma] = useState(false);

  // --- Gestão de polos (admin) ---
  const [novoPolo, setNovoPolo] = useState({ nome: '', descricao: '', dataInicioAulas: '' });

  const [erroPolo, setErroPolo] = useState('');

  const [salvandoPolo, setSalvandoPolo] = useState(false);

  const [editandoPolo, setEditandoPolo] = useState(null);

  // --- Gestão de tipos de instrumento (admin) ---
  const [novoInstrumento, setNovoInstrumento] = useState({ nome: '' });

  const [erroInstrumento, setErroInstrumento] = useState('');

  const [salvandoInstrumento, setSalvandoInstrumento] = useState(false);

  const [editandoInstrumento, setEditandoInstrumento] = useState(null);

  const [instrumentosAberto, setInstrumentosAberto] = useState(false);

  // Cria uma nova turma (dia + faixa de horário) pra um polo/instrumento — só o admin
  // consegue fazer isso (regra do Firestore); os alunos só escolhem entre o que já existe.
  //
  // IMPORTANTE: se já existe uma turma com o mesmo polo+instrumento+dia, os horários
  // novos são ADICIONADOS dentro dela (em vez de criar uma turma separada e duplicada).
  // Antes, esse formulário sempre criava uma turma nova — então toda vez que o admin
  // queria só abrir mais um horário num dia que já tinha turma, acabava criando outra
  // turma do mesmo dia em vez de só aumentar a existente. Isso desfazia qualquer
  // organização feita antes (ex: juntar turmas espalhadas em uma só por instrumento).
  const adicionarTurma = async (e) => {
    e.preventDefault();
    setErroTurma('');
    setAvisoTurma('');

    if (!novaTurma.dia.trim() || !novaTurma.inicio || !novaTurma.fim) {
      setErroTurma('Preencha o nome do dia/grupo e os horários de início e fim.');
      return;
    }
    const duracao = Number(novaTurma.duracao) || 40;
    const horariosNovos = gerarHorarios(novaTurma.inicio, novaTurma.fim, duracao);
    if (horariosNovos.length === 0) {
      setErroTurma('Não deu pra gerar nenhum horário com esses valores — confira início, fim e duração.');
      return;
    }

    const diaDigitado = novaTurma.dia.trim();
    const turmaExistente = turmasCadastradas.find(
      (t) => t.local === novaTurma.local && t.instrumento === novaTurma.instrumento && (t.dia || '').trim() === diaDigitado
    );

    setSalvandoTurma(true);
    try {
      if (turmaExistente) {
        // Já existe turma com esse polo+instrumento+dia — junta os horários novos
        // dentro dela em vez de criar uma turma duplicada. Não duplica horário que já
        // exista (mesmo valor de início).
        const valoresJaExistentes = new Set((turmaExistente.horarios || []).map((h) => h.value));
        const horariosParaAdicionar = horariosNovos.filter((h) => !valoresJaExistentes.has(h.value));
        if (horariosParaAdicionar.length === 0) {
          setAvisoTurma(`A turma "${diaDigitado}" já tinha todos esses horários — nada novo foi adicionado.`);
        } else {
          const horariosFinal = [...(turmaExistente.horarios || []), ...horariosParaAdicionar]
            .sort((a, b) => a.value.localeCompare(b.value));
          await updateDoc(doc(db, 'turmas', turmaExistente.id), { horarios: horariosFinal });
          setAvisoTurma(`Já existia uma turma "${diaDigitado}" pra esse polo/instrumento — adicionei ${horariosParaAdicionar.length} horário(s) novo(s) nela em vez de criar uma turma separada.`);
        }
      } else {
        await addDoc(collection(db, 'turmas'), {
          local: novaTurma.local,
          instrumento: novaTurma.instrumento,
          dia: diaDigitado,
          horarios: horariosNovos,
          criadoEm: new Date().toISOString()
        });
      }
      setNovaTurma({ local: novaTurma.local, instrumento: novaTurma.instrumento, dia: '', inicio: '', fim: '', duracao: 40 });
      setTimeout(() => setAvisoTurma(''), 8000);
    } catch (err) {
      console.error('Erro ao criar/atualizar turma:', err);
      setErroTurma('Erro ao salvar a turma. Tente novamente.');
    } finally {
      setSalvandoTurma(false);
    }
  };

  const removerTurma = async (turmaId) => {
    if (!window.confirm('Remover essa turma da grade? Os alunos já agendados nela continuam com o agendamento deles, só deixa de aparecer como opção pra novos cadastros.')) return;
    try {
      await deleteDoc(doc(db, 'turmas', turmaId));
    } catch (err) {
      console.error('Erro ao remover turma:', err);
      alert('Erro ao remover a turma.');
    }
  };

  // Remove só UM horário específico de dentro de uma turma que tem vários horários
  // gerados (ex: excluir só o bloco das 08:40 de uma turma que vai das 08:00 às 13:20).
  // Se era o último horário da turma, apaga a turma inteira em vez de deixar ela vazia.
  const removerHorarioDaTurma = async (turma, valorHorario) => {
    const alvo = (turma.horarios || []).find(h => h.value === valorHorario);
    const idVaga = `vaga-${turma.local}-${turma.instrumento}-${turma.dia}-${valorHorario}`;
    const ocupado = vagasOcupadas.includes(idVaga);
    const aviso = ocupado
      ? `O horário ${alvo?.label || valorHorario} já tem um aluno agendado. O agendamento dele continua valendo, mas esse horário deixa de aparecer pra novos cadastros. Remover mesmo assim?`
      : `Remover o horário ${alvo?.label || valorHorario} de "${turma.dia}"?`;
    if (!window.confirm(aviso)) return;

    const novosHorarios = (turma.horarios || []).filter(h => h.value !== valorHorario);
    try {
      if (novosHorarios.length === 0) {
        await deleteDoc(doc(db, 'turmas', turma.id));
      } else {
        await updateDoc(doc(db, 'turmas', turma.id), { horarios: novosHorarios });
      }
    } catch (err) {
      console.error('Erro ao remover horário da turma:', err);
      alert('Erro ao remover o horário.');
    }
  };

  // Popula a coleção "turmas" com a grade original (só útil na primeira vez, ou
  // pra recriar algo que foi apagado por engano) — nunca duplica o que já existe.
  const restaurarGradePadrao = async () => {
    const faltando = GRADE_PADRAO.filter(def =>
      !turmasCadastradas.some(t => t.local === def.local && t.instrumento === def.instrumento && t.dia === def.dia)
    );
    if (faltando.length === 0) {
      alert('A grade padrão já está toda cadastrada.');
      return;
    }
    if (!window.confirm(`Isso vai criar ${faltando.length} turma(s) da grade padrão que ainda não existem. Continuar?`)) return;
    try {
      for (const def of faltando) {
        await addDoc(collection(db, 'turmas'), {
          local: def.local,
          instrumento: def.instrumento,
          dia: def.dia,
          horarios: def.horarios,
          criadoEm: new Date().toISOString()
        });
      }
    } catch (err) {
      console.error('Erro ao restaurar grade padrão:', err);
      alert('Erro ao restaurar a grade padrão.');
    }
  };

  // Cria um novo polo (local de ensino) — só o admin consegue (regra do Firestore).
  // O id do documento é um "slug" gerado do nome (ex: "Praia Bonita" -> "praiabonita"),
  // no mesmo padrão dos polos que já existem, pra ficar compatível com o campo "local"
  // usado em turmas e agendamentos.
  const adicionarPolo = async (e) => {
    e.preventDefault();
    setErroPolo('');

    const nome = novoPolo.nome.trim();
    if (!nome) {
      setErroPolo('Preencha o nome do polo.');
      return;
    }
    let id = slugificarPolo(nome);
    if (!id) {
      setErroPolo('Esse nome não gera um identificador válido — use letras ou números.');
      return;
    }
    const idsExistentes = new Set([...idsPadrao, ...polosCadastrados.map(p => p.id)]);
    if (idsExistentes.has(id)) {
      let sufixo = 2;
      while (idsExistentes.has(`${id}${sufixo}`)) sufixo++;
      id = `${id}${sufixo}`;
    }

    setSalvandoPolo(true);
    try {
      await setDoc(doc(db, 'polos', id), {
        nome,
        descricao: novoPolo.descricao.trim(),
        dataInicioAulas: novoPolo.dataInicioAulas || '',
        criadoEm: new Date().toISOString()
      });
      setNovoPolo({ nome: '', descricao: '', dataInicioAulas: '' });
    } catch (err) {
      console.error('Erro ao criar polo:', err);
      setErroPolo('Erro ao salvar o polo. Tente novamente.');
    } finally {
      setSalvandoPolo(false);
    }
  };

  const iniciarEdicaoPolo = (polo) => setEditandoPolo({ id: polo.id, nome: polo.nome, descricao: polo.descricao || '', dataInicioAulas: polo.dataInicioAulas || '' });

  const cancelarEdicaoPolo = () => setEditandoPolo(null);

  // Usa setDoc com merge (em vez de updateDoc) porque um polo padrão pode ainda não
  // ter documento nenhum no Firestore — updateDoc daria erro "no document to update"
  // na primeira edição dele. Com merge, cria se não existir e atualiza se já existir.
  const salvarEdicaoPolo = async (e) => {
    e.preventDefault();
    if (!editandoPolo.nome.trim()) return;
    try {
      await setDoc(doc(db, 'polos', editandoPolo.id), {
        nome: editandoPolo.nome.trim(),
        descricao: editandoPolo.descricao.trim(),
        dataInicioAulas: editandoPolo.dataInicioAulas || ''
      }, { merge: true });
      setEditandoPolo(null);
    } catch (err) {
      console.error('Erro ao editar polo:', err);
      alert('Erro ao salvar as alterações do polo.');
    }
  };

  // Um polo criado pelo admin (não é dos padrão) pode ser apagado de verdade — não
  // existe em outro lugar. Já um polo padrão precisa de uma "marca" (removido: true)
  // em vez de apagar, porque ele reapareceria de novo pelo POLOS_PADRAO no próximo
  // carregamento se só apagássemos o documento (ou se nunca existiu documento).
  const removerPolo = async (polo) => {
    const turmasDoPolo = turmasCadastradas.filter(t => t.local === polo.id);
    const aviso = turmasDoPolo.length > 0
      ? `Esse polo tem ${turmasDoPolo.length} turma(s) na grade de horários e pode ter alunos já agendados nele. Remover o polo NÃO apaga as turmas nem os agendamentos — eles só ficam "órfãos" (sem o nome do polo aparecendo certo). O recomendado é remover as turmas desse polo primeiro, na seção "Grade de Horários" abaixo. Remover o polo "${polo.nome}" mesmo assim?`
      : `Remover o polo "${polo.nome}"?`;
    if (!window.confirm(aviso)) return;
    try {
      if (idsPadrao.has(polo.id)) {
        await setDoc(doc(db, 'polos', polo.id), { removido: true }, { merge: true });
      } else {
        await deleteDoc(doc(db, 'polos', polo.id));
      }
    } catch (err) {
      console.error('Erro ao remover polo:', err);
      alert('Erro ao remover o polo.');
    }
  };

  // Desfaz qualquer edição/remoção feita nos polos padrão, voltando ao nome/descrição
  // original do código — apaga o documento de "override" deles no Firestore, se existir.
  const restaurarPolosPadrao = async () => {
    const alterados = POLOS_PADRAO.filter(def => polosCadastrados.some(p => p.id === def.id));
    if (alterados.length === 0) {
      alert('Os polos padrão já estão todos no estado original.');
      return;
    }
    if (!window.confirm(`Isso vai desfazer edições/remoções feitas nos polos padrão (${alterados.map(a => a.nome).join(', ')}), voltando ao nome e descrição originais. Continuar?`)) return;
    try {
      for (const def of alterados) {
        await deleteDoc(doc(db, 'polos', def.id));
      }
    } catch (err) {
      console.error('Erro ao restaurar polos padrão:', err);
      alert('Erro ao restaurar os polos padrão.');
    }
  };

  const adicionarInstrumento = async (e) => {
    e.preventDefault();
    setErroInstrumento('');

    const nome = novoInstrumento.nome.trim();
    if (!nome) {
      setErroInstrumento('Preencha o nome do instrumento.');
      return;
    }
    let id = normalizarTexto(nome);
    if (!id) {
      setErroInstrumento('Esse nome não gera um identificador válido — use letras ou números.');
      return;
    }
    const idsExistentes = new Set([...idsInstrumentosPadrao, ...instrumentosCadastrados.map(i => i.id)]);
    if (idsExistentes.has(id)) {
      let sufixo = 2;
      while (idsExistentes.has(`${id}${sufixo}`)) sufixo++;
      id = `${id}${sufixo}`;
    }

    setSalvandoInstrumento(true);
    try {
      await setDoc(doc(db, 'instrumentos', id), {
        nome,
        criadoEm: new Date().toISOString()
      });
      setNovoInstrumento({ nome: '' });
    } catch (err) {
      console.error('Erro ao criar instrumento:', err);
      setErroInstrumento('Erro ao salvar o instrumento. Tente novamente.');
    } finally {
      setSalvandoInstrumento(false);
    }
  };

  const iniciarEdicaoInstrumento = (inst) => setEditandoInstrumento({ id: inst.id, nome: nomeInstrumento(inst.id, INSTRUMENTOS) });

  const cancelarEdicaoInstrumento = () => setEditandoInstrumento(null);

  // setDoc com merge pelo mesmo motivo do salvarEdicaoPolo: um tipo padrão pode ainda
  // não ter documento nenhum no Firestore na primeira edição dele.
  const salvarEdicaoInstrumento = async (e) => {
    e.preventDefault();
    if (!editandoInstrumento.nome.trim()) return;
    try {
      await setDoc(doc(db, 'instrumentos', editandoInstrumento.id), {
        nome: editandoInstrumento.nome.trim()
      }, { merge: true });
      setEditandoInstrumento(null);
    } catch (err) {
      console.error('Erro ao editar instrumento:', err);
      alert('Erro ao salvar as alterações do instrumento.');
    }
  };

  // Mesma lógica do removerPolo: um tipo padrão leva uma marca "removido" (senão ele
  // reaparece pelo INSTRUMENTOS_PADRAO no próximo carregamento), um tipo criado pelo
  // admin é apagado de verdade.
  const removerInstrumento = async (inst) => {
    const turmasDoTipo = turmasCadastradas.filter(t => t.instrumento === inst.id);
    const aviso = turmasDoTipo.length > 0
      ? `Esse tipo de instrumento tem ${turmasDoTipo.length} turma(s) na grade de horários e pode ter alunos já agendados nela(s). Remover o tipo NÃO apaga as turmas nem os agendamentos — eles só ficam "órfãos" (sem o nome do instrumento aparecendo certo). O recomendado é remover as turmas desse tipo primeiro, na "Grade de Horários". Remover "${nomeInstrumento(inst.id, INSTRUMENTOS)}" mesmo assim?`
      : `Remover o tipo de instrumento "${nomeInstrumento(inst.id, INSTRUMENTOS)}"?`;
    if (!window.confirm(aviso)) return;
    try {
      if (idsInstrumentosPadrao.has(inst.id)) {
        await setDoc(doc(db, 'instrumentos', inst.id), { removido: true }, { merge: true });
      } else {
        await deleteDoc(doc(db, 'instrumentos', inst.id));
      }
    } catch (err) {
      console.error('Erro ao remover instrumento:', err);
      alert('Erro ao remover o instrumento.');
    }
  };

  const restaurarInstrumentosPadrao = async () => {
    const alterados = INSTRUMENTOS_PADRAO.filter(def => instrumentosCadastrados.some(i => i.id === def.id));
    if (alterados.length === 0) {
      alert('Os tipos de instrumento padrão já estão todos no estado original.');
      return;
    }
    if (!window.confirm(`Isso vai desfazer edições/remoções feitas nos tipos padrão (${alterados.map(a => nomeInstrumento(a.id)).join(', ')}), voltando ao nome original. Continuar?`)) return;
    try {
      for (const def of alterados) {
        await deleteDoc(doc(db, 'instrumentos', def.id));
      }
    } catch (err) {
      console.error('Erro ao restaurar tipos de instrumento padrão:', err);
      alert('Erro ao restaurar os tipos de instrumento padrão.');
    }
  };

  // --- Integrantes da Turma de Banda (aba "Banda") ---
  // Guardados como um array direto no documento do POLO ("integrantesBanda"), não no
  // cadastro do aluno — é uma lista de gestão própria (nome + função), separada do
  // cadastro normal, e assim aparece de graça no Portal do Aluno e no Portal da Igreja
  // sem precisar de nenhuma regra nova do Firestore (polos já é público pra leitura).
  // O Firestore não permite atualizar só 1 item de dentro de um array — por isso toda
  // alteração reescreve o array inteiro (usando o que já está carregado no estado).
  const adicionarIntegranteBanda = async (poloId, nome, funcao) => {
    const nomeLimpo = (nome || '').trim();
    if (!nomeLimpo) {
      alert('Digite o nome do integrante antes de adicionar.');
      return;
    }
    const atual = LOCALIZACOES.find(l => l.id === poloId)?.integrantesBanda || [];
    const novoIntegrante = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, nome: nomeLimpo, funcao: funcao || FUNCOES_BANDA[0] };
    try {
      await setDoc(doc(db, 'polos', poloId), { integrantesBanda: [...atual, novoIntegrante] }, { merge: true });
    } catch (err) {
      console.error('Erro ao adicionar integrante da banda:', err);
      alert('Erro ao adicionar esse integrante.');
    }
  };

  const alterarIntegranteBanda = async (poloId, integranteId, campo, valor) => {
    const atual = LOCALIZACOES.find(l => l.id === poloId)?.integrantesBanda || [];
    const atualizado = atual.map(integrante => integrante.id === integranteId ? { ...integrante, [campo]: valor } : integrante);
    try {
      await setDoc(doc(db, 'polos', poloId), { integrantesBanda: atualizado }, { merge: true });
    } catch (err) {
      console.error('Erro ao alterar integrante da banda:', err);
      alert('Erro ao salvar essa alteração.');
    }
  };

  const removerIntegranteBanda = async (poloId, integranteId) => {
    const atual = LOCALIZACOES.find(l => l.id === poloId)?.integrantesBanda || [];
    try {
      await setDoc(doc(db, 'polos', poloId), { integrantesBanda: atual.filter(integrante => integrante.id !== integranteId) }, { merge: true });
    } catch (err) {
      console.error('Erro ao remover integrante da banda:', err);
      alert('Erro ao remover esse integrante.');
    }
  };

  return { formNovoIntegranteBanda, setFormNovoIntegranteBanda, novaTurma, setNovaTurma, erroTurma, setErroTurma, avisoTurma, setAvisoTurma, salvandoTurma, setSalvandoTurma, novoPolo, setNovoPolo, erroPolo, setErroPolo, salvandoPolo, setSalvandoPolo, editandoPolo, setEditandoPolo, novoInstrumento, setNovoInstrumento, erroInstrumento, setErroInstrumento, salvandoInstrumento, setSalvandoInstrumento, editandoInstrumento, setEditandoInstrumento, instrumentosAberto, setInstrumentosAberto, adicionarTurma, removerTurma, removerHorarioDaTurma, restaurarGradePadrao, adicionarPolo, iniciarEdicaoPolo, cancelarEdicaoPolo, salvarEdicaoPolo, removerPolo, restaurarPolosPadrao, adicionarInstrumento, iniciarEdicaoInstrumento, cancelarEdicaoInstrumento, salvarEdicaoInstrumento, removerInstrumento, restaurarInstrumentosPadrao, adicionarIntegranteBanda, alterarIntegranteBanda, removerIntegranteBanda };
}
