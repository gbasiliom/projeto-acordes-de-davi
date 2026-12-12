import { useState, useEffect } from 'react';
import { addDoc, collection, deleteDoc, doc, setDoc } from 'firebase/firestore';
import { db } from '../firebase.js';

// Hook de configurações (proprietário, materiais, certificados e backup) — extraído do App.jsx (etapa 3 da divisão), sem mudar comportamento:
// estado e handlers deste domínio, recebendo por parâmetro o que vem de fora dele.
export default function useConfiguracao({ agendamentos, turmasCadastradas, polosCadastrados, vagasOcupadas, dadosProprietario }) {
  const [novoMaterial, setNovoMaterial] = useState({ titulo: '', tipo: 'PDF', instrumento: 'todos', link: '' });

  const [erroMaterial, setErroMaterial] = useState('');

  const [salvandoMaterial, setSalvandoMaterial] = useState(false);

  const [formProprietario, setFormProprietario] = useState({ nome: '', cpf: '', endereco: '' });

  const [salvandoProprietario, setSalvandoProprietario] = useState(false);

  const [mensagemProprietario, setMensagemProprietario] = useState('');

  const [alunoCertificado, setAlunoCertificado] = useState('');

  const [instrumentoCertificado, setInstrumentoCertificado] = useState('Violão');

  const [emitirCertificado, setEmitirCertificado] = useState(false);

  // --- Materiais/vídeos de estudo (aba Materiais) ---
  const adicionarMaterial = async (e) => {
    e.preventDefault();
    setErroMaterial('');
    const titulo = novoMaterial.titulo.trim();
    const link = novoMaterial.link.trim();
    if (!titulo || !link) {
      setErroMaterial('Preencha o título e o link do material.');
      return;
    }
    setSalvandoMaterial(true);
    try {
      await addDoc(collection(db, 'materiais'), {
        titulo,
        tipo: novoMaterial.tipo,
        instrumento: novoMaterial.instrumento,
        link,
        criadoEm: new Date().toISOString()
      });
      setNovoMaterial({ titulo: '', tipo: 'PDF', instrumento: 'todos', link: '' });
    } catch (err) {
      console.error('Erro ao salvar material:', err);
      setErroMaterial('Erro ao salvar o material. Tente novamente.');
    } finally {
      setSalvandoMaterial(false);
    }
  };

  const removerMaterial = async (id) => {
    if (!window.confirm('Remover esse material da lista de todos os alunos?')) return;
    try {
      await deleteDoc(doc(db, 'materiais', id));
    } catch (err) {
      console.error('Erro ao remover material:', err);
      alert('Erro ao remover o material.');
    }
  };

  // Salva o cadastro do proprietário/emissor (aba Configurações) — nome, CPF e
  // endereço que passam a aparecer no recibo, pra você poder usar ele pra
  // controle fiscal. Um único documento, sobrescrito toda vez que você salva.
  const salvarProprietario = async (e) => {
    e.preventDefault();
    setSalvandoProprietario(true);
    setMensagemProprietario('');
    try {
      await setDoc(doc(db, 'configuracoes', 'proprietario'), {
        nome: formProprietario.nome.trim(),
        cpf: formProprietario.cpf.trim(),
        endereco: formProprietario.endereco.trim()
      });
      setMensagemProprietario('Dados salvos! Já aparecem nos próximos recibos gerados.');
      setTimeout(() => setMensagemProprietario(''), 4000);
    } catch (err) {
      console.error('Erro ao salvar dados do proprietário:', err);
      setMensagemProprietario('Erro ao salvar. Tente novamente em instantes.');
    } finally {
      setSalvandoProprietario(false);
    }
  };

  // Baixa um arquivo .json com uma foto de tudo que está carregado agora (alunos,
  // turmas, polos e vagas ocupadas) — não faz nenhuma leitura extra no Firestore, só
  // empacota o que os listeners já trouxeram. Serve de segurança antes de qualquer
  // mudança grande (trocar grade, importar planilha, editar/remover um polo etc.).
  const fazerBackup = () => {
    const backup = {
      geradoEm: new Date().toISOString(),
      agendamentos,
      turmas: turmasCadastradas,
      polos: polosCadastrados,
      vagasOcupadas
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dataFormatada = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `backup-acordes-de-davi-${dataFormatada}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Assim que os dados do proprietário chegarem do Firestore, preenche o formulário
  // da aba Configurações com eles (pra você ver o que já está salvo ao abrir a aba).
  useEffect(() => {
    setFormProprietario({
      nome: dadosProprietario.nome,
      cpf: dadosProprietario.cpf,
      endereco: dadosProprietario.endereco
    });
  }, [dadosProprietario.nome, dadosProprietario.cpf, dadosProprietario.endereco]);

  return { novoMaterial, setNovoMaterial, erroMaterial, setErroMaterial, salvandoMaterial, setSalvandoMaterial, formProprietario, setFormProprietario, salvandoProprietario, setSalvandoProprietario, mensagemProprietario, setMensagemProprietario, alunoCertificado, setAlunoCertificado, instrumentoCertificado, setInstrumentoCertificado, emitirCertificado, setEmitirCertificado, adicionarMaterial, removerMaterial, salvarProprietario, fazerBackup };
}
