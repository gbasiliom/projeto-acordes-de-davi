import { useState } from 'react';
import { slugificarPolo } from '../regras.mjs';
import { setDoc, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../firebase.js';

// Hook de igrejas mantenedoras (cadastro, pacotes, parcelas e acesso) — extraído do App.jsx (etapa 3 da divisão), sem mudar comportamento:
// estado e handlers deste domínio, recebendo por parâmetro o que vem de fora dele.
export default function useIgrejas({ igrejasCadastradas, garantirNumeroRecibo, dispararReciboAutomatico, usuario, setMensagemSucesso }) {
  const [novaIgreja, setNovaIgreja] = useState({ nome: '', poloId: '', responsavel: '', telefone: '' });

  const [erroIgreja, setErroIgreja] = useState('');

  const [salvandoIgreja, setSalvandoIgreja] = useState(false);

  const [editandoIgreja, setEditandoIgreja] = useState(null);

  // --- Acesso da igreja ao Portal da Igreja (criado pelo admin, aba Igrejas) ---
  const [acessoIgrejaAberto, setAcessoIgrejaAberto] = useState(null);

  const [formAcessoIgreja, setFormAcessoIgreja] = useState({ email: '', senha: '' });

  const [erroAcessoIgreja, setErroAcessoIgreja] = useState('');

  const [salvandoAcessoIgreja, setSalvandoAcessoIgreja] = useState(false);

  // --- Pagamento via Pix da Igreja (uma cobrança única por igreja/polo, gerada
  // pelo admin — separado do Pix por aluno acima, que continua existindo igual) ---
  const [igrejaComPixAberto, setIgrejaComPixAberto] = useState(null); // id da igreja com Pix aberto

  const [igrejaAlunoExpandido, setIgrejaAlunoExpandido] = useState(null); // id do agendamento com histórico/avaliações abertos no Portal da Igreja

  const [dadosPixIgreja, setDadosPixIgreja] = useState(null);

  const [erroPixIgreja, setErroPixIgreja] = useState('');

  const [gerandoPixIgreja, setGerandoPixIgreja] = useState(false);

  // --- Igrejas (mantenedoras de pacote) ---
  // Não existe "igreja padrão" nem tombstone aqui (diferente de Polos) — toda igreja
  // cadastrada foi criada pela tela, então criar/editar/remover são operações diretas.
  const adicionarIgreja = async (e) => {
    e.preventDefault();
    setErroIgreja('');

    const nome = novaIgreja.nome.trim();
    if (!nome) {
      setErroIgreja('Preencha o nome da igreja.');
      return;
    }
    if (!novaIgreja.poloId) {
      setErroIgreja('Escolha a qual polo essa igreja está vinculada.');
      return;
    }
    let id = slugificarPolo(nome);
    if (!id) {
      setErroIgreja('Esse nome não gera um identificador válido — use letras ou números.');
      return;
    }
    const idsExistentes = new Set(igrejasCadastradas.map(i => i.id));
    if (idsExistentes.has(id)) {
      let sufixo = 2;
      while (idsExistentes.has(`${id}${sufixo}`)) sufixo++;
      id = `${id}${sufixo}`;
    }

    setSalvandoIgreja(true);
    try {
      await setDoc(doc(db, 'igrejas', id), {
        nome,
        poloId: novaIgreja.poloId,
        responsavel: novaIgreja.responsavel.trim(),
        telefone: novaIgreja.telefone.trim(),
        criadoEm: new Date().toISOString()
      });
      setNovaIgreja({ nome: '', poloId: '', responsavel: '', telefone: '' });
    } catch (err) {
      console.error('Erro ao criar igreja:', err);
      setErroIgreja('Erro ao salvar a igreja. Tente novamente.');
    } finally {
      setSalvandoIgreja(false);
    }
  };

  const iniciarEdicaoIgreja = (igreja) => setEditandoIgreja({
    id: igreja.id,
    nome: igreja.nome,
    poloId: igreja.poloId || '',
    responsavel: igreja.responsavel || '',
    telefone: igreja.telefone || ''
  });

  const cancelarEdicaoIgreja = () => setEditandoIgreja(null);

  const salvarEdicaoIgreja = async (e) => {
    e.preventDefault();
    if (!editandoIgreja.nome.trim() || !editandoIgreja.poloId) return;
    try {
      await updateDoc(doc(db, 'igrejas', editandoIgreja.id), {
        nome: editandoIgreja.nome.trim(),
        poloId: editandoIgreja.poloId,
        responsavel: editandoIgreja.responsavel.trim(),
        telefone: editandoIgreja.telefone.trim()
      });
      setEditandoIgreja(null);
    } catch (err) {
      console.error('Erro ao editar igreja:', err);
      alert('Erro ao salvar as alterações da igreja.');
    }
  };

  const removerIgreja = async (igreja) => {
    if (!window.confirm(`Remover o cadastro da igreja "${igreja.nome}"? Isso não apaga alunos, turmas nem o polo — só remove esse cadastro de cobrança.`)) return;
    try {
      await deleteDoc(doc(db, 'igrejas', igreja.id));
    } catch (err) {
      console.error('Erro ao remover igreja:', err);
      alert('Erro ao remover a igreja.');
    }
  };

  // Ativa a cobrança em pacote de um polo direto pela aba Pagamentos, sem precisar ir na
  // aba Igrejas primeiro — cria um cadastro de igreja "mínimo" (só nome e polo) que já
  // libera forma/data/valor/status/recibo nesse card. Responsável e telefone ficam em
  // branco e podem ser preenchidos depois, editando essa igreja normalmente na aba Igrejas.
  const criarRegistroPacotePolo = async (polo) => {
    let id = slugificarPolo(polo.nome) || polo.id;
    const idsExistentes = new Set(igrejasCadastradas.map(i => i.id));
    if (idsExistentes.has(id)) {
      let sufixo = 2;
      while (idsExistentes.has(`${id}${sufixo}`)) sufixo++;
      id = `${id}${sufixo}`;
    }
    try {
      await setDoc(doc(db, 'igrejas', id), {
        nome: polo.nome,
        poloId: polo.id,
        responsavel: '',
        telefone: '',
        criadoEm: new Date().toISOString()
      });
    } catch (err) {
      console.error('Erro ao ativar pagamento do polo:', err);
      alert('Erro ao ativar o pagamento desse polo. Tente novamente.');
    }
  };

  // Valor combinado da igreja: é a cobrança ÚNICA que vira o Pix do polo inteiro —
  // completamente separado do "Valor combinado" de cada aluno na aba Pagamentos, que
  // continua existindo e funcionando do jeito que já funcionava.
  const alterarValorCombinadoIgreja = async (id, novoValor) => {
    try {
      const valor = novoValor === '' ? null : Number(novoValor);
      await updateDoc(doc(db, 'igrejas', id), { valorCombinado: valor });
    } catch (err) {
      console.error('Erro ao alterar valor combinado da igreja:', err);
      alert('Erro ao salvar o valor combinado.');
    }
  };

  const alterarFormaPagamentoIgreja = async (id, novaForma) => {
    try {
      await updateDoc(doc(db, 'igrejas', id), { formaPagamento: novaForma });
    } catch (err) {
      console.error('Erro ao alterar forma de pagamento da igreja:', err);
      alert('Erro ao alterar a forma de pagamento.');
    }
  };

  const alterarDataPagamentoIgreja = async (id, novaData) => {
    try {
      await updateDoc(doc(db, 'igrejas', id), { dataPagamento: novaData });
    } catch (err) {
      console.error('Erro ao alterar data de pagamento da igreja:', err);
      alert('Erro ao alterar a data de pagamento.');
    }
  };

  const alternarPagamentoIgreja = async (id, statusAtual) => {
    try {
      const novoStatus = !statusAtual;
      await updateDoc(doc(db, 'igrejas', id), { pago: novoStatus });
      if (novoStatus) {
        try { await garantirNumeroRecibo('igrejas', id); } catch (errNumero) {
          console.error('Erro ao gerar o número do recibo:', errNumero);
        }
        dispararReciboAutomatico({ igrejaId: id });
      }
    } catch (err) {
      console.error('Erro ao atualizar pagamento da igreja:', err);
    }
  };

  // Parcelas de pacotes divididos (hoje só Água Limpa, em 2x — ver PARCELAS_POR_POLO):
  // cada parcela tem seu próprio valor/data/status, guardados em campos separados
  // (parcela1Valor, parcela1Pago, parcela1DataPagamento, parcela2Valor, ...) em vez de uma
  // lista, porque o Firestore não permite atualizar só 1 item de dentro de um array — e
  // esses campos ficam parados (sem uso) em qualquer polo com 1 parcela só (integral).
  const alterarValorParcelaIgreja = async (id, numeroParcela, novoValor) => {
    try {
      const valor = novoValor === '' ? null : Number(novoValor);
      await updateDoc(doc(db, 'igrejas', id), { [`parcela${numeroParcela}Valor`]: valor });
    } catch (err) {
      console.error('Erro ao alterar valor da parcela:', err);
      alert('Erro ao salvar o valor dessa parcela.');
    }
  };

  const alterarDataPagamentoParcelaIgreja = async (id, numeroParcela, novaData) => {
    try {
      await updateDoc(doc(db, 'igrejas', id), { [`parcela${numeroParcela}DataPagamento`]: novaData });
    } catch (err) {
      console.error('Erro ao alterar data de pagamento da parcela:', err);
      alert('Erro ao alterar a data de pagamento.');
    }
  };

  const alternarPagamentoParcelaIgreja = async (id, numeroParcela, statusAtual) => {
    try {
      const novoStatus = !statusAtual;
      await updateDoc(doc(db, 'igrejas', id), { [`parcela${numeroParcela}Pago`]: novoStatus });
      if (novoStatus) {
        try { await garantirNumeroRecibo('igrejas', id, `parcela${numeroParcela}NumeroRecibo`); } catch (errNumero) {
          console.error('Erro ao gerar o número do recibo da parcela:', errNumero);
        }
      }
    } catch (err) {
      console.error('Erro ao atualizar pagamento da parcela:', err);
    }
  };

  // Cria (ou redefine a senha de) o login do Portal da Igreja — feito por você, aqui na
  // aba Igrejas. Passa por uma função serverless (não mexe direto no Firebase Auth
  // daqui do navegador) porque criar uma conta pelo front-end loga automaticamente COMO
  // essa conta nova — isso derrubaria a SUA sessão de admin no meio do cadastro. Feito
  // no back-end, sua sessão continua intacta e a igreja recebe um e-mail/senha próprios.
  //
  // Sempre que você mudar o polo de uma igreja que já tem acesso criado, clique em
  // "Redefinir senha" de novo (mesmo sem trocar a senha) — é isso que atualiza, por
  // baixo dos panos, qual polo essa conta pode enxergar.
  const criarOuRedefinirAcessoIgreja = async (igreja, e) => {
    e.preventDefault();
    setErroAcessoIgreja('');
    const email = formAcessoIgreja.email.trim();
    const senha = formAcessoIgreja.senha;
    if (!email || !senha) {
      setErroAcessoIgreja('Preencha e-mail e senha pra criar o acesso.');
      return;
    }
    if (senha.length < 6) {
      setErroAcessoIgreja('A senha precisa ter pelo menos 6 caracteres.');
      return;
    }
    setSalvandoAcessoIgreja(true);
    try {
      const idToken = await usuario.getIdToken();
      const resposta = await fetch('/api/igrejas/criar-acesso', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ igrejaId: igreja.id, email, senha })
      });
      const dados = await resposta.json();
      if (!resposta.ok) {
        throw new Error(dados?.erro || 'Não foi possível criar o acesso agora.');
      }
      setAcessoIgrejaAberto(null);
      setFormAcessoIgreja({ email: '', senha: '' });
      setMensagemSucesso(`Acesso da igreja "${igreja.nome}" salvo! Repasse o e-mail e a senha pra ela entrar no "Portal da Igreja".`);
      setTimeout(() => setMensagemSucesso(''), 8000);
    } catch (err) {
      console.error('Erro ao criar acesso da igreja:', err);
      setErroAcessoIgreja(err.message || 'Erro ao criar o acesso. Tente novamente.');
    } finally {
      setSalvandoAcessoIgreja(false);
    }
  };

  // Gera o Pix da igreja — chamado pelo admin OU pela própria igreja logada no Portal da
  // Igreja. Usa a mesma função serverless /api/mercadopago/criar-pix, mandando igrejaId
  // em vez de agendamentoId, pra distinguir os dois casos no back-end.
  const gerarPixIgreja = async (igreja) => {
    setErroPixIgreja('');
    setDadosPixIgreja(null);
    setGerandoPixIgreja(true);
    try {
      const idToken = await usuario.getIdToken();
      const resposta = await fetch('/api/mercadopago/criar-pix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ igrejaId: igreja.id, email: usuario.email })
      });
      const dados = await resposta.json();
      if (!resposta.ok) {
        throw new Error(dados?.erro || 'Não foi possível gerar o Pix agora.');
      }
      setDadosPixIgreja(dados);
      setIgrejaComPixAberto(igreja.id);
    } catch (err) {
      console.error('Erro ao gerar Pix da igreja:', err);
      setErroPixIgreja(err.message || 'Não foi possível gerar o Pix agora. Tente novamente em instantes.');
    } finally {
      setGerandoPixIgreja(false);
    }
  };

  return { novaIgreja, setNovaIgreja, erroIgreja, setErroIgreja, salvandoIgreja, setSalvandoIgreja, editandoIgreja, setEditandoIgreja, acessoIgrejaAberto, setAcessoIgrejaAberto, formAcessoIgreja, setFormAcessoIgreja, erroAcessoIgreja, setErroAcessoIgreja, salvandoAcessoIgreja, setSalvandoAcessoIgreja, igrejaComPixAberto, setIgrejaComPixAberto, igrejaAlunoExpandido, setIgrejaAlunoExpandido, dadosPixIgreja, setDadosPixIgreja, erroPixIgreja, setErroPixIgreja, gerandoPixIgreja, setGerandoPixIgreja, adicionarIgreja, iniciarEdicaoIgreja, cancelarEdicaoIgreja, salvarEdicaoIgreja, removerIgreja, criarRegistroPacotePolo, alterarValorCombinadoIgreja, alterarFormaPagamentoIgreja, alterarDataPagamentoIgreja, alternarPagamentoIgreja, alterarValorParcelaIgreja, alterarDataPagamentoParcelaIgreja, alternarPagamentoParcelaIgreja, criarOuRedefinirAcessoIgreja, gerarPixIgreja };
}
