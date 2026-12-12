import { useState } from 'react';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { auth, db } from '../firebase.js';
import { runTransaction, doc, collection, deleteDoc, updateDoc, setDoc, addDoc } from 'firebase/firestore';
import { parseLinhaCSV } from '../utilitarios.mjs';
import { normalizarTexto } from '../regras.mjs';

// Hook de alunos (cadastro, edição, horários e importação) — extraído do App.jsx (etapa 3 da divisão), sem mudar comportamento:
// estado e handlers deste domínio, recebendo por parâmetro o que vem de fora dele.
export default function useAlunos({ poloSelecionado, instrumentoSelecionado, vagaSelecionada, vagasOcupadas, vagasDisponiveis, setUsuario, setMensagemSucesso, setPoloSelecionado, setInstrumentoSelecionado, setVagaSelecionada, setAbaAtiva, agendamentos, setMensagemImportacao, setNovaAvaliacao, turmasCadastradas, usuario, polosCadastrados }) {
  const [editandoAluno, setEditandoAluno] = useState(null);

  const [erroEdicaoAluno, setErroEdicaoAluno] = useState('');

  const [salvandoEdicaoAluno, setSalvandoEdicaoAluno] = useState(false);

  // --- Adicionar outro horário a um aluno já cadastrado (mesmo login/uid, sem recadastro) ---
  const [adicionandoHorarioPara, setAdicionandoHorarioPara] = useState(null); // { uid, nome, telefone }

  const [novoHorarioForm, setNovoHorarioForm] = useState({ local: '', instrumento: '', dia: '', horarioValue: '' });

  const [erroAdicaoHorario, setErroAdicaoHorario] = useState('');

  const [salvandoAdicaoHorario, setSalvandoAdicaoHorario] = useState(false);

  const [filtroLocal, setFiltroLocal] = useState('todos');

  const [filtroInstrumento, setFiltroInstrumento] = useState('todos');

  const [dadosAluno, setDadosAluno] = useState({ nome: '', telefone: '', email: '', senha: '' });

  const [erroAgendamento, setErroAgendamento] = useState('');

  const [salvandoAgendamento, setSalvandoAgendamento] = useState(false);

  // Agenda uma vaga: cria (ou reaproveita) a conta do aluno no Firebase Auth,
  // marca a vaga como ocupada e grava o agendamento — tudo numa transação,
  // pra dois alunos nunca conseguirem reservar o mesmo horário ao mesmo tempo.
  const handleAgendar = async (e) => {
    e.preventDefault();
    setErroAgendamento('');

    if (!poloSelecionado || !instrumentoSelecionado || !vagaSelecionada) {
      setErroAgendamento('Escolha o polo, o instrumento e o horário antes de continuar.');
      return;
    }
    if (!dadosAluno.nome || !dadosAluno.email || !dadosAluno.senha) {
      setErroAgendamento('Preencha nome, e-mail e senha para concluir o cadastro.');
      return;
    }
    if (dadosAluno.senha.length < 6) {
      setErroAgendamento('A senha precisa ter pelo menos 6 caracteres.');
      return;
    }
    if (vagasOcupadas.includes(vagaSelecionada)) {
      setErroAgendamento('Esse horário acabou de ser reservado por outra pessoa. Escolha outro.');
      return;
    }

    const vaga = vagasDisponiveis.find(v => v.id === vagaSelecionada);
    if (!vaga) {
      setErroAgendamento('Não encontrei esse horário. Escolha novamente.');
      return;
    }

    setSalvandoAgendamento(true);
    try {
      // Garante que existe uma conta de aluno autenticada antes de gravar o agendamento.
      let credencial;
      try {
        credencial = await createUserWithEmailAndPassword(auth, dadosAluno.email, dadosAluno.senha);
      } catch (errCriar) {
        if (errCriar.code === 'auth/email-already-in-use') {
          // Esse e-mail já tem conta — tenta entrar com a senha informada. Cobre dois casos
          // legítimos: (1) Banda, onde vários integrantes compartilham um e-mail de propósito,
          // e (2) qualquer aluno que já teve conta antes (ex.: a coordenação apagou um
          // agendamento antigo dele, mas a conta de login nunca foi apagada) e está se
          // cadastrando de novo pra uma aula nova — se a senha bater, é a mesma pessoa, deixa
          // continuar. Só bloqueia de verdade se a senha não confere (sinal real de que o
          // e-mail é de outra pessoa).
          try {
            credencial = await signInWithEmailAndPassword(auth, dadosAluno.email, dadosAluno.senha);
          } catch (errLogin) {
            setErroAgendamento('Esse e-mail já tem cadastro, mas a senha não confere. Se você já é aluno(a), use a mesma senha do cadastro anterior. Se não for seu e-mail, use um diferente.');
            setSalvandoAgendamento(false);
            return;
          }
        } else if (errCriar.code === 'auth/invalid-email') {
          setErroAgendamento('Esse e-mail não parece válido.');
          setSalvandoAgendamento(false);
          return;
        } else {
          throw errCriar;
        }
      }

      const uid = credencial.user.uid;

      // Atualiza o "usuario" logo aqui, sem esperar o listener onAuthStateChanged
      // avisar (ele é assíncrono e pode demorar um instante) — é o que faz o Portal
      // do Aluno já reconhecer esse login na hora de ir pra aba "portal" duas linhas
      // abaixo. Sem isso, a troca de aba acontecia rápido demais: a página ainda via
      // a sessão anônima antiga por uma fração de segundo e mostrava de novo a tela
      // de agendamento (ou "nenhuma aula agendada") em vez do portal com a aula nova.
      setUsuario(credencial.user);

      await runTransaction(db, async (transaction) => {
        const vagaRef = doc(db, 'vagas', vagaSelecionada);
        const vagaSnap = await transaction.get(vagaRef);
        if (vagaSnap.exists()) {
          throw new Error('VAGA_OCUPADA');
        }
        transaction.set(vagaRef, { ocupado: true });

        const agendamentoRef = doc(collection(db, 'agendamentos'));
        transaction.set(agendamentoRef, {
          nome: dadosAluno.nome,
          telefone: dadosAluno.telefone || '',
          local: poloSelecionado,
          instrumento: instrumentoSelecionado,
          dia: vaga.dia,
          horario: vaga.horario,
          horarioLabel: vaga.horarioLabel,
          slotId: vagaSelecionada,
          uid,
          presenca: false,
          // Mata Fria/Penha do Côco é cobrado por aula individual; os demais polos
          // (São Luiz, Chalé, Água Limpa, Igreja Tabernáculo, e qualquer polo novo)
          // começam como pacote — o admin ajusta exceção por exceção na aba Pagamentos.
          tipoPagamento: poloSelecionado === 'matafria' ? 'individual' : 'pacote',
          formaPagamento: 'pix',
          dataPagamento: '',
          pago: false,
          criadoEm: new Date().toISOString()
        });
      });

      setMensagemSucesso('Aula agendada com sucesso! Você já está logado — confira no seu Portal do Aluno.');
      setPoloSelecionado('');
      setInstrumentoSelecionado('');
      setVagaSelecionada('');
      setDadosAluno({ nome: '', telefone: '', email: '', senha: '' });
      setTimeout(() => setMensagemSucesso(''), 5000);
      setAbaAtiva('portal');
    } catch (err) {
      console.error("Erro ao agendar:", err);
      if (err.message === 'VAGA_OCUPADA') {
        setErroAgendamento('Esse horário acabou de ser reservado por outra pessoa. Escolha outro.');
      } else {
        setErroAgendamento('Erro ao agendar. Tente novamente em instantes.');
      }
    } finally {
      setSalvandoAgendamento(false);
    }
  };

  // Exclui o cadastro e, na sequência, libera o horário dele (apaga o documento
  // correspondente em "vagas") pra outro aluno poder pegar essa vaga depois. A exclusão
  // do aluno sempre acontece primeiro e sozinha; se a vaga não conseguir ser liberada
  // (ex: a regra do Firestore ainda não foi atualizada pra permitir isso), o aluno já
  // saiu da lista mesmo assim — só o horário continua bloqueado até você resolver isso.
  const excluirAgendamento = async (id) => {
    if (!window.confirm('Tem certeza que deseja excluir este registro? Isso também libera o horário dele pra outro aluno.')) return;

    const item = agendamentos.find(a => a.id === id);
    try {
      await deleteDoc(doc(db, 'agendamentos', id));
    } catch (err) {
      console.error("Erro ao excluir:", err);
      alert('Erro ao excluir registro.');
      return;
    }

    if (item?.slotId) {
      try {
        await deleteDoc(doc(db, 'vagas', item.slotId));
      } catch (errVaga) {
        console.error('Erro ao liberar a vaga:', errVaga);
        setMensagemImportacao('Aluno excluído, mas não consegui liberar o horário dele automaticamente — confira se a regra do Firestore pra "vagas" já permite exclusão pelo admin.');
        setTimeout(() => setMensagemImportacao(''), 10000);
      }
    }
  };

  // Correção de cadastro — nome, telefone, polo e instrumento. Importante: isso só
  // corrige o CADASTRO (o texto que aparece nas telas); não mexe na "vaga" reservada
  // (coleção vagas/slotId) que trava aquele dia/horário. Se mudar o polo ou o instrumento
  // de alguém aqui, o horário antigo continua marcado como ocupado (ninguém mais consegue
  // pegar aquele lugar) e o horário exibido pro aluno pode não bater mais com o novo polo/
  // instrumento. Pra manter a grade 100% certa depois de mudar polo/instrumento, o ideal
  // ainda é excluir e recadastrar (libera a vaga antiga e deixa escolher um horário novo)
  // — mas ficou liberado editar aqui direto pra correções rápidas de cadastro.
  const iniciarEdicaoAluno = (item) => {
    setErroEdicaoAluno('');
    setNovaAvaliacao({ data: '', texto: '' });
    setEditandoAluno({
      id: item.id,
      uid: item.uid || null,
      nome: item.nome || '',
      telefone: item.telefone || '',
      local: item.local || '',
      instrumento: item.instrumento || '',
      dia: item.dia || '',
      horarioValue: (typeof item.horario === 'object' ? item.horario?.value : item.horario) || '',
      slotIdOriginal: item.slotId || null,
      novoEmail: '',
      novaSenha: ''
    });
  };

  const cancelarEdicaoAluno = () => {
    setEditandoAluno(null);
    setErroEdicaoAluno('');
  };

  // Salva nome/telefone/polo/instrumento direto no Firestore (como já era). Se o campo
  // "novo e-mail" ou "nova senha" for preenchido, chama a API que corrige o LOGIN do
  // aluno (Firebase Auth) — isso não dá pra fazer aqui do navegador, porque mudar o
  // e-mail/senha de outra conta não é permitido pelo SDK do cliente logado como admin.
  // Não mostra o e-mail atual porque ele não fica salvo no Firestore, só no Auth — o
  // campo sempre começa em branco e, se deixar em branco, o e-mail/senha atuais continuam
  // os mesmos.
  const salvarEdicaoAluno = async (e) => {
    e.preventDefault();
    const nome = editandoAluno.nome.trim();
    if (!nome) {
      setErroEdicaoAluno('O nome não pode ficar em branco.');
      return;
    }
    const novoEmail = editandoAluno.novoEmail.trim();
    const novaSenha = editandoAluno.novaSenha;
    if (novaSenha && novaSenha.length < 6) {
      setErroEdicaoAluno('A nova senha precisa ter pelo menos 6 caracteres.');
      return;
    }
    setErroEdicaoAluno('');
    setSalvandoEdicaoAluno(true);
    try {
      const dia = editandoAluno.dia || '';
      const horarioValue = editandoAluno.horarioValue || '';
      const turmaEscolhida = turmasCadastradas.find(
        (t) => t.local === editandoAluno.local && t.instrumento === editandoAluno.instrumento && t.dia === dia
      );
      const horarioEscolhido = turmaEscolhida?.horarios?.find((h) => h.value === horarioValue);
      // Só monta um slotId novo quando turma E horário estão escolhidos — se faltar algum
      // (dado antigo incompleto), não tenta trocar vaga, só salva o resto do cadastro.
      const novoSlotId = dia && horarioValue
        ? `vaga-${editandoAluno.local}-${editandoAluno.instrumento}-${dia}-${horarioValue}`
        : null;
      const slotIdAntigo = editandoAluno.slotIdOriginal || null;
      const trocouHorario = novoSlotId && novoSlotId !== slotIdAntigo;

      if (trocouHorario) {
        // Troca de horário: reserva a vaga nova e só confirma a troca se ela estiver livre —
        // tudo numa transação, igual ao cadastro público, pra nunca dar dois alunos na mesma
        // vaga. A vaga antiga só é liberada DEPOIS da troca confirmar certo.
        await runTransaction(db, async (transaction) => {
          const novaVagaRef = doc(db, 'vagas', novoSlotId);
          const novaVagaSnap = await transaction.get(novaVagaRef);
          if (novaVagaSnap.exists()) {
            throw new Error('VAGA_OCUPADA');
          }
          transaction.set(novaVagaRef, { ocupado: true });
          transaction.update(doc(db, 'agendamentos', editandoAluno.id), {
            nome,
            telefone: editandoAluno.telefone.trim(),
            local: editandoAluno.local,
            instrumento: editandoAluno.instrumento,
            dia,
            horario: horarioValue,
            horarioLabel: horarioEscolhido?.label || '',
            slotId: novoSlotId
          });
        });
        if (slotIdAntigo) {
          try {
            await deleteDoc(doc(db, 'vagas', slotIdAntigo));
          } catch (errVagaAntiga) {
            console.error('Erro ao liberar a vaga antiga:', errVagaAntiga);
            setMensagemImportacao('Horário trocado, mas não consegui liberar a vaga antiga automaticamente — confira a regra do Firestore pra "vagas".');
            setTimeout(() => setMensagemImportacao(''), 10000);
          }
        }
      } else {
        await updateDoc(doc(db, 'agendamentos', editandoAluno.id), {
          nome,
          telefone: editandoAluno.telefone.trim(),
          local: editandoAluno.local,
          instrumento: editandoAluno.instrumento
        });
      }

      if (novoEmail || novaSenha) {
        const idToken = await usuario.getIdToken();
        const enviarAcesso = (confirmarCompartilhado) => fetch('/api/alunos/editar-acesso', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
          body: JSON.stringify({ agendamentoId: editandoAluno.id, novoEmail, novaSenha, confirmarCompartilhado })
        });
        let resposta = await enviarAcesso(false);
        let dados = await resposta.json().catch(() => ({}));
        if (resposta.status === 409 && dados?.codigo === 'CONTA_COMPARTILHADA') {
          const seguir = window.confirm(`${dados.erro}\n\nOK = mudar pra todos.\nCancelar = não mexer no login (pra separar esse aluno, use Gestão > "Acesso ao Portal do Aluno" > "Tirar deste e-mail").`);
          if (!seguir) throw new Error('Cadastro salvo. O e-mail/senha não foi alterado (login compartilhado).');
          resposta = await enviarAcesso(true);
          dados = await resposta.json().catch(() => ({}));
        }
        if (!resposta.ok) {
          throw new Error(dados?.erro || 'Cadastro salvo, mas não consegui atualizar o e-mail/senha agora.');
        }
      }

      setEditandoAluno(null);
    } catch (err) {
      console.error('Erro ao editar cadastro do aluno:', err);
      if (err.message === 'VAGA_OCUPADA') {
        setErroEdicaoAluno('Esse horário acabou de ser reservado por outra pessoa (ou já é de outro aluno). Escolha outro.');
      } else {
        setErroEdicaoAluno(err.message || 'Erro ao salvar as alterações do aluno.');
      }
    } finally {
      setSalvandoEdicaoAluno(false);
    }
  };

  // Abre o formulário de "mais um horário" pro aluno do card/linha clicado. Precisa do uid
  // (conta de login dele no Firebase Auth) já salvo no agendamento original — cadastros
  // muito antigos, de antes desse campo existir, podem não ter; nesse caso, orienta a
  // corrigir primeiro pela edição normal.
  const iniciarAdicaoHorario = (item) => {
    if (!item.uid) {
      alert('Esse cadastro ainda não tem uma conta de login vinculada, então não dá pra adicionar outro horário a ele ainda. Libere o acesso dele primeiro em Gestão > "Acesso ao Portal do Aluno" (defina um e-mail e senha).');
      return;
    }
    setErroAdicaoHorario('');
    setNovoHorarioForm({ local: item.local || '', instrumento: item.instrumento || '', dia: '', horarioValue: '' });
    setAdicionandoHorarioPara({ uid: item.uid, nome: item.nome, telefone: item.telefone || '' });
  };

  const cancelarAdicaoHorario = () => {
    setAdicionandoHorarioPara(null);
    setErroAdicaoHorario('');
  };

  // Cria mais um agendamento (horário) pro MESMO aluno que já tem cadastro e login —
  // reaproveita o uid que ele já tem no Firebase Auth, sem pedir a senha dele e sem criar
  // conta nova (ao contrário do cadastro público em handleAgendar, que pede e-mail/senha
  // porque não sabe ainda se a pessoa já tem conta). É a mesma transação de reserva de
  // vaga usada ali e na troca de horário em salvarEdicaoAluno, só que aqui SEMPRE cria um
  // agendamento novo — nunca edita um existente — pra o aluno acumular horários, não trocar.
  const salvarAdicaoHorario = async (e) => {
    e.preventDefault();
    const { local, instrumento, dia, horarioValue } = novoHorarioForm;
    if (!local || !instrumento || !dia || !horarioValue) {
      setErroAdicaoHorario('Escolha o polo, o instrumento, a turma e o horário.');
      return;
    }

    const turma = turmasCadastradas.find(
      (t) => t.local === local && t.instrumento === instrumento && t.dia === dia
    );
    const horarioEscolhido = turma?.horarios?.find((h) => h.value === horarioValue);
    const novoSlotId = `vaga-${local}-${instrumento}-${dia}-${horarioValue}`;

    setErroAdicaoHorario('');
    setSalvandoAdicaoHorario(true);
    try {
      await runTransaction(db, async (transaction) => {
        const vagaRef = doc(db, 'vagas', novoSlotId);
        const vagaSnap = await transaction.get(vagaRef);
        if (vagaSnap.exists()) {
          throw new Error('VAGA_OCUPADA');
        }
        transaction.set(vagaRef, { ocupado: true });

        const agendamentoRef = doc(collection(db, 'agendamentos'));
        transaction.set(agendamentoRef, {
          nome: adicionandoHorarioPara.nome,
          telefone: adicionandoHorarioPara.telefone || '',
          local,
          instrumento,
          dia,
          horario: horarioValue,
          horarioLabel: horarioEscolhido?.label || '',
          slotId: novoSlotId,
          uid: adicionandoHorarioPara.uid,
          presenca: false,
          // Mesma regra de tipoPagamento do cadastro público — cada horário tem seu
          // próprio controle de pagamento, independente dos outros horários desse aluno.
          tipoPagamento: local === 'matafria' ? 'individual' : 'pacote',
          formaPagamento: 'pix',
          dataPagamento: '',
          pago: false,
          criadoEm: new Date().toISOString()
        });
      });

      setAdicionandoHorarioPara(null);
      setMensagemImportacao('Horário adicionado! O aluno já vê essa aula no Portal dele, com o mesmo login de antes.');
      setTimeout(() => setMensagemImportacao(''), 6000);
    } catch (err) {
      console.error('Erro ao adicionar horário:', err);
      if (err.message === 'VAGA_OCUPADA') {
        setErroAdicaoHorario('Esse horário acabou de ser reservado por outra pessoa (ou já é de outro aluno). Escolha outro.');
      } else {
        setErroAdicaoHorario('Erro ao adicionar o horário. Tente novamente em instantes.');
      }
    } finally {
      setSalvandoAdicaoHorario(false);
    }
  };

  // Restaura um backup .json (baixado pelo botão "Baixar Backup") — substitui TODOS os
  // alunos, turmas e polos atuais pelos dados salvos naquele arquivo. Recria cada
  // documento com o MESMO id que ele tinha no backup, pra manter intactas as referências
  // (o slotId de um agendamento aponta pra um id em "vagas", por exemplo).
  // Isso substitui o antigo "Importar CSV" genérico, que criava um registro novo pra
  // cada linha sem checar se o aluno já existia — a causa mais provável dos duplicados.
  const handleImportarBackup = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onerror = () => {
      setMensagemImportacao('Não foi possível ler esse arquivo. Tente selecionar o arquivo de novo.');
    };
    reader.onload = async (event) => {
      let backup;
      try {
        backup = JSON.parse(event.target.result);
      } catch (err) {
        setMensagemImportacao('Esse arquivo não é um backup válido (não é um .json legível).');
        return;
      }

      if (!Array.isArray(backup.agendamentos) || !Array.isArray(backup.turmas) || !Array.isArray(backup.polos)) {
        setMensagemImportacao('Esse arquivo não parece ser um backup gerado pelo botão "Baixar Backup".');
        return;
      }

      const dataBackup = backup.geradoEm ? new Date(backup.geradoEm).toLocaleString('pt-BR') : 'data desconhecida';
      const confirmar = window.confirm(
        `Isso vai APAGAR os cadastros atuais (${agendamentos.length} alunos, ${turmasCadastradas.length} turmas, ${polosCadastrados.length} polos salvos no Firestore) e substituir pelos dados do backup de ${dataBackup} (${backup.agendamentos.length} alunos, ${backup.turmas.length} turmas, ${backup.polos.length} polos). Essa ação não pode ser desfeita. Se não tiver certeza, cancela aqui e clica em "Baixar Backup" primeiro pra guardar o estado atual antes de restaurar. Continuar?`
      );
      if (!confirmar) return;

      // A coleção "vagas" tem uma regra no Firestore que impede QUALQUER exclusão ou
      // alteração dela por qualquer usuário, admin incluído (allow update, delete: if
      // false — é assim de propósito, pra nunca liberar de novo um horário já ocupado
      // sem querer). Por isso a restauração nunca apaga nem sobrescreve uma vaga que já
      // existe — só cria as que estão no backup e ainda não existem agora. Efeito
      // colateral: se o backup for de um momento com MENOS vagas ocupadas do que agora,
      // as vagas ocupadas depois do backup continuam bloqueadas mesmo sem o agendamento
      // correspondente — só dá pra liberar isso manualmente no Console do Firebase.
      const vagasAtuais = new Set(vagasOcupadas);

      try {
        for (const item of agendamentos) await deleteDoc(doc(db, 'agendamentos', item.id));
        for (const item of turmasCadastradas) await deleteDoc(doc(db, 'turmas', item.id));
        for (const item of polosCadastrados) await deleteDoc(doc(db, 'polos', item.id));

        for (const item of backup.agendamentos) {
          const { id, ...dadosItem } = item;
          await setDoc(doc(db, 'agendamentos', id), dadosItem);
        }
        for (const item of backup.turmas) {
          const { id, ...dadosItem } = item;
          await setDoc(doc(db, 'turmas', id), dadosItem);
        }
        for (const item of backup.polos) {
          const { id, ...dadosItem } = item;
          await setDoc(doc(db, 'polos', id), dadosItem);
        }
        for (const idVaga of (backup.vagasOcupadas || [])) {
          if (vagasAtuais.has(idVaga)) continue;
          await setDoc(doc(db, 'vagas', idVaga), { ocupado: true });
        }

        setMensagemImportacao(`Backup de ${dataBackup} restaurado: ${backup.agendamentos.length} alunos, ${backup.turmas.length} turmas e ${backup.polos.length} polos.`);
        setTimeout(() => setMensagemImportacao(''), 15000);
      } catch (err) {
        console.error('Erro ao restaurar backup:', err);
        setMensagemImportacao('Erro ao restaurar o backup — pode ter ficado parcialmente aplicado. Veja o console do navegador para detalhes.');
      }
    };
    reader.readAsText(file);
  };

  // Migração pontual: lê a planilha de respostas do formulário do São Luiz e
  // recria os alunos com horário FIXO na grade nova — Violão na sexta, Bateria
  // no sábado, em ordem de inscrição, ignorando o horário que cada um escolheu
  // no formulário original. Substitui os registros antigos do polo São Luiz
  // (que estavam com telefone/e-mail trocados por causa da importação anterior).
  const handleMigrarSaoLuiz = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onerror = () => {
      setMensagemImportacao('Não foi possível ler esse arquivo. Tente selecionar o arquivo de novo.');
    };
    reader.onload = async (event) => {
      try {
        const linhas = event.target.result.split(/\r?\n/).filter(l => l.trim());
        if (linhas.length < 2) {
          setMensagemImportacao('Planilha vazia ou em formato inesperado.');
          return;
        }

        const cabecalho = parseLinhaCSV(linhas[0]).map(c => c.toLowerCase().trim());
        const idx = {
          nome: cabecalho.findIndex(c => c.includes('nome')),
          telefone: cabecalho.findIndex(c => c.includes('telefone')),
          instrumento: cabecalho.findIndex(c => c.includes('instrumento') && c.includes('quer')),
          possui: cabecalho.findIndex(c => c.includes('possu'))
        };

        if (idx.nome === -1 || idx.instrumento === -1) {
          setMensagemImportacao('Não consegui identificar as colunas de nome/instrumento nessa planilha.');
          return;
        }

        const alunosViolao = [];
        const alunosBateria = [];

        for (let i = 1; i < linhas.length; i++) {
          const cols = parseLinhaCSV(linhas[i]);
          const nome = (cols[idx.nome] || '').trim();
          if (!nome) continue;

          const telefone = idx.telefone > -1 ? (cols[idx.telefone] || '').trim() : '';
          const instrumentoRaw = (cols[idx.instrumento] || '').toLowerCase();
          const temInstrumentoProprio = idx.possui > -1 ? /sim/i.test(cols[idx.possui] || '') : undefined;
          const registro = { nome, telefone, temInstrumentoProprio };

          if (instrumentoRaw.includes('bat')) {
            alunosBateria.push(registro);
          } else {
            alunosViolao.push(registro);
          }
        }

        const horariosViolao = turmasCadastradas
          .filter(t => t.local === 'saoluiz' && t.instrumento === 'violao')
          .flatMap(t => (t.horarios || []).map(h => ({ dia: t.dia, horario: h })));
        const horariosBateria = turmasCadastradas
          .filter(t => t.local === 'saoluiz' && t.instrumento === 'bateria')
          .flatMap(t => (t.horarios || []).map(h => ({ dia: t.dia, horario: h })));

        if (horariosViolao.length === 0 || horariosBateria.length === 0) {
          setMensagemImportacao('Antes de migrar, cria as turmas de São Luiz (Violão e Bateria) na aba Horários — ou clica em "Restaurar grade padrão" lá.');
          return;
        }

        const montarAgendamentos = (lista, horariosDisponiveis, instrumento) => {
          const prontos = [];
          const semVaga = [];
          lista.forEach((aluno, i) => {
            const slot = horariosDisponiveis[i];
            if (!slot) {
              semVaga.push(aluno.nome);
              return;
            }
            const slotId = `vaga-saoluiz-${instrumento}-${slot.dia}-${slot.horario.value}`;
            const dadosAgendamento = {
              nome: aluno.nome,
              telefone: aluno.telefone,
              local: 'saoluiz',
              instrumento,
              dia: slot.dia,
              horario: slot.horario.value,
              horarioLabel: slot.horario.label,
              slotId,
              presenca: false,
              tipoPagamento: 'pacote',
              formaPagamento: 'pix',
              dataPagamento: '',
              pago: false,
              criadoEm: new Date().toISOString()
            };
            if (aluno.temInstrumentoProprio !== undefined) {
              dadosAgendamento.temInstrumentoProprio = aluno.temInstrumentoProprio;
            }
            prontos.push(dadosAgendamento);
          });
          return { prontos, semVaga };
        };

        const { prontos: prontosViolao, semVaga: semVagaViolao } = montarAgendamentos(alunosViolao, horariosViolao, 'violao');
        const { prontos: prontosBateria, semVaga: semVagaBateria } = montarAgendamentos(alunosBateria, horariosBateria, 'bateria');

        const antigosSaoLuiz = agendamentos.filter(a => a.local === 'saoluiz');
        const confirmar = window.confirm(
          `Isso vai apagar os ${antigosSaoLuiz.length} cadastros atuais do polo São Luiz e recriar ${prontosViolao.length + prontosBateria.length} alunos com horário fixo (${prontosViolao.length} violão na sexta, ${prontosBateria.length} bateria no sábado). Continuar?`
        );
        if (!confirmar) return;

        for (const antigo of antigosSaoLuiz) {
          await deleteDoc(doc(db, 'agendamentos', antigo.id));
          if (antigo.slotId) {
            try {
              await deleteDoc(doc(db, 'vagas', antigo.slotId));
            } catch (errVaga) {
              console.error('Erro ao liberar vaga antiga do São Luiz:', errVaga);
            }
          }
        }

        // Mantém o login (uid) de quem já tinha conta: sem isso a aula recriada some do
        // Portal do Aluno, porque o portal busca as aulas pelo uid. Busca pelo nome no
        // polo inteiro (e, se não achar, em qualquer polo) e só usa quando há UMA conta.
        const uidPorNome = (nome) => {
          const chave = normalizarTexto(nome);
          const achar = (lista) => [...new Set(lista.filter(a => a.uid && normalizarTexto(a.nome) === chave).map(a => a.uid))];
          const doPolo = achar(antigosSaoLuiz);
          if (doPolo.length === 1) return doPolo[0];
          const geral = achar(agendamentos);
          return geral.length === 1 ? geral[0] : null;
        };

        for (const registro of [...prontosViolao, ...prontosBateria]) {
          const uidExistente = uidPorNome(registro.nome);
          if (uidExistente) registro.uid = uidExistente;
          await addDoc(collection(db, 'agendamentos'), registro);
          await setDoc(doc(db, 'vagas', registro.slotId), { ocupado: true });
        }

        let resumo = `Migração concluída: ${prontosViolao.length} de violão (sexta) e ${prontosBateria.length} de bateria (sábado) cadastrados com horário fixo.`;
        if (semVagaViolao.length) resumo += ` Sem vaga de violão (excedeu as 8 vagas da manhã): ${semVagaViolao.join(', ')}.`;
        if (semVagaBateria.length) resumo += ` Sem vaga de bateria (excedeu as 8 vagas da manhã): ${semVagaBateria.join(', ')}.`;
        setMensagemImportacao(resumo);
        setTimeout(() => setMensagemImportacao(''), 15000);
      } catch (err) {
        console.error('Erro na migração da planilha:', err);
        setMensagemImportacao('Erro ao processar a planilha. Veja o console do navegador para detalhes.');
      }
    };
    reader.readAsText(file);
  };

  const agendamentosFiltrados = agendamentos
    .filter(item => {
      const matchLocal = filtroLocal === 'todos' || item.local === filtroLocal;
      const matchInst = filtroInstrumento === 'todos' || item.instrumento === filtroInstrumento;
      return matchLocal && matchInst;
    })
    // Ordem de horário "pura": compara só o horário (08:00 de qualquer polo vem antes de
    // 08:40 de qualquer polo), sem agrupar por polo antes. Só desempata por dia e, por
    // último, por nome — quando o horário é exatamente igual (ou nenhum dos dois tem).
    .sort((a, b) =>
      (a.horario || '').localeCompare(b.horario || '') ||
      (a.dia || '').localeCompare(b.dia || '') ||
      (a.nome || '').localeCompare(b.nome || '')
    );

  return { editandoAluno, setEditandoAluno, erroEdicaoAluno, setErroEdicaoAluno, salvandoEdicaoAluno, setSalvandoEdicaoAluno, adicionandoHorarioPara, setAdicionandoHorarioPara, novoHorarioForm, setNovoHorarioForm, erroAdicaoHorario, setErroAdicaoHorario, salvandoAdicaoHorario, setSalvandoAdicaoHorario, filtroLocal, setFiltroLocal, filtroInstrumento, setFiltroInstrumento, dadosAluno, setDadosAluno, erroAgendamento, setErroAgendamento, salvandoAgendamento, setSalvandoAgendamento, handleAgendar, excluirAgendamento, iniciarEdicaoAluno, cancelarEdicaoAluno, salvarEdicaoAluno, iniciarAdicaoHorario, cancelarAdicaoHorario, salvarAdicaoHorario, handleImportarBackup, handleMigrarSaoLuiz, agendamentosFiltrados };
}
