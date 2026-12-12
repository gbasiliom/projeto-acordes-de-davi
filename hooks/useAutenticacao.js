import { useState } from 'react';
import { signInWithEmailAndPassword, signOut, sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../firebase.js';
// Hook de autenticação (admin, aluno e igreja) — extraído do App.jsx (etapa 3 da divisão), sem mudar comportamento:
// estado e handlers deste domínio, recebendo por parâmetro o que vem de fora dele.
export default function useAutenticacao({ setAbaAtiva }) {
  const [emailAdmin, setEmailAdmin] = useState('');

  const [senhaAdmin, setSenhaAdmin] = useState('');

  const [erroLogin, setErroLogin] = useState('');

  // --- Portal do Aluno (login individual) ---
  const [emailAluno, setEmailAluno] = useState('');

  const [senhaAluno, setSenhaAluno] = useState('');

  const [erroLoginAluno, setErroLoginAluno] = useState('');

  // --- Portal da Igreja (login da igreja mantenedora) ---
  const [emailIgreja, setEmailIgreja] = useState('');

  const [senhaIgreja, setSenhaIgreja] = useState('');

  const [erroLoginIgreja, setErroLoginIgreja] = useState('');

  // --- "Esqueci minha senha" (compartilhado pelos três logins: admin, aluno, igreja) ---
  const [mensagemResetSenha, setMensagemResetSenha] = useState('');

  const fazerLogin = async (e) => {
    e.preventDefault();
    setErroLogin('');
    try {
      await signInWithEmailAndPassword(auth, emailAdmin, senhaAdmin);
      setAbaAtiva('gerenciar');
      setEmailAdmin('');
      setSenhaAdmin('');
    } catch (err) {
      console.error("Erro ao fazer login:", err);
      setErroLogin('E-mail ou senha inválidos. Verifique os dados no Firebase.');
    }
  };

  const fazerLogout = async () => {
    try {
      await signOut(auth);
      setAbaAtiva('painel');
    } catch (err) {
      console.error("Erro ao sair:", err);
    }
  };

  const fazerLoginAluno = async (e) => {
    e.preventDefault();
    setErroLoginAluno('');
    try {
      await signInWithEmailAndPassword(auth, emailAluno, senhaAluno);
      setAbaAtiva('portal');
      setEmailAluno('');
      setSenhaAluno('');
    } catch (err) {
      console.error("Erro ao fazer login do aluno:", err);
      setErroLoginAluno('E-mail ou senha inválidos. Se ainda não tem cadastro, use "Novo Cadastro".');
    }
  };

  const fazerLoginIgreja = async (e) => {
    e.preventDefault();
    setErroLoginIgreja('');
    try {
      await signInWithEmailAndPassword(auth, emailIgreja, senhaIgreja);
      setAbaAtiva('portalIgreja');
      setEmailIgreja('');
      setSenhaIgreja('');
    } catch (err) {
      console.error("Erro ao fazer login da igreja:", err);
      setErroLoginIgreja('E-mail ou senha inválidos. O acesso da igreja é criado pela coordenação, na aba Igrejas.');
    }
  };

  // Envia o e-mail de redefinição de senha nativo do Firebase — serve pros três logins
  // (admin, aluno, igreja), porque os três usam e-mail real como identificador no Auth.
  // Por segurança, SEMPRE mostra a mesma mensagem de sucesso, exista ou não aquele e-mail
  // cadastrado (não dá pra deixar alguém descobrir, só tentando, quem tem conta ou não).
  // O único erro distinto é "e-mail inválido", que é só um problema de formato.
  const enviarResetSenha = async (email, setErro) => {
    const emailLimpo = (email || '').trim();
    if (!emailLimpo) {
      setErro('Digite seu e-mail no campo acima e clique em "Esqueci minha senha" de novo.');
      return;
    }
    setErro('');
    setMensagemResetSenha('');
    try {
      await sendPasswordResetEmail(auth, emailLimpo);
    } catch (err) {
      console.error('Erro ao enviar e-mail de redefinição de senha:', err);
      if (err.code === 'auth/invalid-email') {
        setErro('Esse e-mail não parece válido.');
        return;
      }
      // Qualquer outro erro (ex: auth/user-not-found) cai na mesma mensagem de sucesso —
      // de propósito, pelo motivo explicado acima.
    }
    setMensagemResetSenha('Se esse e-mail estiver cadastrado, enviamos um link pra redefinir a senha. Confira também a caixa de spam.');
    setTimeout(() => setMensagemResetSenha(''), 10000);
  };

  return { emailAdmin, setEmailAdmin, senhaAdmin, setSenhaAdmin, erroLogin, setErroLogin, emailAluno, setEmailAluno, senhaAluno, setSenhaAluno, erroLoginAluno, setErroLoginAluno, emailIgreja, setEmailIgreja, senhaIgreja, setSenhaIgreja, erroLoginIgreja, setErroLoginIgreja, mensagemResetSenha, setMensagemResetSenha, fazerLogin, fazerLogout, fazerLoginAluno, fazerLoginIgreja, enviarResetSenha };
}
