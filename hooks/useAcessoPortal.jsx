import { useState, useRef, useMemo, useEffect } from 'react';
import { normalizarTexto } from '../regras.mjs';
import { updateDoc, doc } from 'firebase/firestore';
import { db } from '../firebase.js';
import { CheckCircle, KeyRound } from 'lucide-react';
import { formatarDataCurta } from '../utilitarios.mjs';

// Hook de acesso ao Portal do Aluno (duplicados e logins compartilhados) — extraído do App.jsx (etapa 3 da divisão), sem mudar comportamento:
// estado e handlers deste domínio, recebendo por parâmetro o que vem de fora dele.
export default function useAcessoPortal({ agendamentos, souAdmin, usuario, descreverAula }) {
  // --- Acesso ao Portal do Aluno: juntar no MESMO login todas as aulas de um aluno ---
  const [painelAcessoAberto, setPainelAcessoAberto] = useState(false);

  const [contasLogin, setContasLogin] = useState({}); // uid -> { email, ultimoLogin }

  const [escolhaAcesso, setEscolhaAcesso] = useState({}); // chave -> { modo: 'conta'|'nova', uid, email, senha }

  const [corrigindoAcesso, setCorrigindoAcesso] = useState(null); // chave em andamento

  const [mensagemAcesso, setMensagemAcesso] = useState(null); // { tipo: 'ok'|'erro', texto }

  const [buscaAcessoManual, setBuscaAcessoManual] = useState('');

  const [selecaoAcessoManual, setSelecaoAcessoManual] = useState([]); // agendamentoIds

  const [mostrarSemLogin, setMostrarSemLogin] = useState(false);

  const [mostrarCompartilhadosAprovados, setMostrarCompartilhadosAprovados] = useState(false);

  const uidsConsultadosRef = useRef(new Set());

  // Agrupa os alunos por nome + telefone normalizados (sem acento/espaço/maiúscula) e
  // devolve só os grupos com mais de um registro — candidatos a cadastro duplicado.
  // Só compara quando os dois campos existem, pra não arriscar juntar duas pessoas
  // diferentes que só têm o nome parecido e nenhum telefone cadastrado.
  //
  // Um grupo some do aviso quando TODOS os registros dele já foram aprovados (campo
  // duplicadoAprovado) — é o "aval" de que não é duplicado de verdade, e sim o mesmo
  // aluno com 2 aulas por semana em dias diferentes. Se aparecer um 3º registro novo
  // desse mesmo aluno depois, o grupo volta a aparecer (porque nem todos estão
  // aprovados ainda) — é só clicar em aprovar de novo que ele inclui o novo também.
  const gruposDuplicados = useMemo(() => {
    const mapa = new Map();
    agendamentos.forEach(item => {
      const chaveNome = normalizarTexto(item.nome);
      const chaveTelefone = normalizarTexto(item.telefone);
      if (!chaveNome || !chaveTelefone) return;
      const chave = `${chaveNome}|${chaveTelefone}`;
      if (!mapa.has(chave)) mapa.set(chave, []);
      mapa.get(chave).push(item);
    });
    return Array.from(mapa.values()).filter(grupo => grupo.length > 1 && !grupo.every(item => item.duplicadoAprovado));
  }, [agendamentos]);

  // "Aval" do admin: marca esse grupo como aulas diferentes de propósito (não duplicado),
  // sem excluir nenhum registro — só some o aviso da lista.
  const aprovarGrupoDuplicado = async (grupo) => {
    try {
      await Promise.all(
        grupo.map(item => updateDoc(doc(db, 'agendamentos', item.id), { duplicadoAprovado: true }))
      );
    } catch (err) {
      console.error('Erro ao aprovar grupo como não-duplicado:', err);
      alert('Erro ao salvar essa aprovação. Tente novamente.');
    }
  };

  // ---------------------------------------------------------------------------------
  // Acesso ao Portal do Aluno
  // O portal mostra só as aulas cujo campo "uid" é o login do aluno. Se uma aula do mesmo
  // aluno ficou SEM uid (migração/importação) ou com o uid de OUTRA conta (cadastrou 2x
  // com e-mails diferentes), ela some do portal. Aqui o admin acha e corrige isso.
  //
  // "Mesmo aluno" = mesmo nome (sem acento/espaço/maiúscula) + últimos 8 dígitos do
  // telefone (assim "(98) 98888-7777" e "5598988887777" batem). Aulas sem telefone entram
  // no grupo do mesmo nome quando só existe um telefone pra esse nome — mas aí o caso não
  // é "claro" e precisa da sua confirmação (não entra no "corrigir todos").
  // ---------------------------------------------------------------------------------
  const gruposAcessoPortal = useMemo(() => {
    const vazio = { divergentes: [], semLogin: [], compartilhadosPendentes: [], compartilhadosAprovados: [] };
    if (!souAdmin) return vazio;
    const ultimos8 = (tel) => (tel || '').replace(/\D/g, '').slice(-8);
    const porNome = new Map();
    agendamentos.forEach(item => {
      const nome = normalizarTexto(item.nome);
      if (!nome) return;
      if (!porNome.has(nome)) porNome.set(nome, []);
      porNome.get(nome).push(item);
    });

    const grupos = [];
    porNome.forEach((lista, nome) => {
      const porTelefone = new Map();
      const semTelefone = [];
      lista.forEach(item => {
        const tel = ultimos8(item.telefone);
        if (!tel) { semTelefone.push(item); return; }
        if (!porTelefone.has(tel)) porTelefone.set(tel, []);
        porTelefone.get(tel).push(item);
      });
      if (porTelefone.size <= 1) {
        const [tel, itens] = porTelefone.size === 1 ? Array.from(porTelefone.entries())[0] : ['', []];
        grupos.push({ chave: `${nome}|${tel}`, itens: [...itens, ...semTelefone], claro: semTelefone.length === 0 });
      } else {
        porTelefone.forEach((itens, tel) => grupos.push({ chave: `${nome}|${tel}`, itens, claro: true }));
        if (semTelefone.length) grupos.push({ chave: `${nome}|sem-telefone`, itens: semTelefone, claro: false });
      }
    });

    const divergentes = [];
    const semLogin = [];
    grupos.forEach(g => {
      const uids = [...new Set(g.itens.map(i => i.uid).filter(Boolean))];
      const semUid = g.itens.filter(i => !i.uid).length;
      if (uids.length === 0) semLogin.push({ ...g, uids });
      else if (uids.length > 1 || semUid > 0) divergentes.push({ ...g, uids, semUid, obvio: g.claro && uids.length === 1 });
    });
    const porNomeAluno = (a, b) => (a.itens[0].nome || '').localeCompare(b.itens[0].nome || '');
    divergentes.sort(porNomeAluno);
    semLogin.sort(porNomeAluno);

    // E-mail compartilhado: o MESMO login com alunos de nomes diferentes (irmãos, pai com
    // filhos, banda). Entra na hora, mas fica aqui até o admin aprovar — e volta a aparecer
    // se um aluno novo entrar nesse login depois (igual ao "Não é duplicado").
    const porUid = new Map();
    agendamentos.forEach(item => {
      if (!item.uid) return;
      if (!porUid.has(item.uid)) porUid.set(item.uid, []);
      porUid.get(item.uid).push(item);
    });
    const compartilhados = [];
    porUid.forEach((itens, uid) => {
      const alunos = new Map();
      itens.forEach(item => {
        const chave = normalizarTexto(item.nome) || 'sem-nome';
        if (!alunos.has(chave)) alunos.set(chave, []);
        alunos.get(chave).push(item);
      });
      if (alunos.size > 1) {
        compartilhados.push({
          uid,
          itens,
          alunos: Array.from(alunos.values()),
          pendente: !itens.every(i => i.compartilhamentoAprovado === true)
        });
      }
    });
    compartilhados.sort((a, b) => (a.itens[0].nome || '').localeCompare(b.itens[0].nome || ''));
    return {
      divergentes,
      semLogin,
      compartilhadosPendentes: compartilhados.filter(g => g.pendente),
      compartilhadosAprovados: compartilhados.filter(g => !g.pendente)
    };
  }, [agendamentos, souAdmin]);

  const alunosAcessoManual = useMemo(() => {
    const termo = normalizarTexto(buscaAcessoManual);
    if (!souAdmin || termo.length < 2) return [];
    return agendamentos
      .filter(a => normalizarTexto(a.nome).includes(termo) || selecaoAcessoManual.includes(a.id))
      .sort((a, b) => (a.nome || '').localeCompare(b.nome || ''))
      .slice(0, 40);
  }, [agendamentos, buscaAcessoManual, selecaoAcessoManual, souAdmin]);

  const chamarApiAcesso = async (corpo) => {
    const idToken = await usuario.getIdToken();
    const resposta = await fetch('/api/alunos/unificar-acesso', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify(corpo)
    });
    const dados = await resposta.json().catch(() => ({}));
    if (!resposta.ok) {
      const erro = new Error(dados?.erro || 'Não consegui corrigir agora. Tente de novo em instantes.');
      erro.codigo = dados?.codigo;
      throw erro;
    }
    return dados;
  };

  // Busca o e-mail/último login das contas envolvidas (só as que ainda não foram buscadas),
  // pra você saber qual login o aluno realmente usa antes de escolher qual manter.
  useEffect(() => {
    if (!souAdmin || !painelAcessoAberto) return;
    const uids = new Set();
    gruposAcessoPortal.divergentes.forEach(g => g.uids.forEach(u => uids.add(u)));
    gruposAcessoPortal.compartilhadosPendentes.forEach(g => uids.add(g.uid));
    gruposAcessoPortal.compartilhadosAprovados.forEach(g => uids.add(g.uid));
    agendamentos.filter(a => selecaoAcessoManual.includes(a.id) && a.uid).forEach(a => uids.add(a.uid));
    const faltando = [...uids].filter(u => !uidsConsultadosRef.current.has(u));
    if (faltando.length === 0) return;
    faltando.forEach(u => uidsConsultadosRef.current.add(u));
    chamarApiAcesso({ acao: 'consultar', uids: faltando })
      .then(dados => setContasLogin(prev => ({ ...prev, ...(dados.contas || {}) })))
      .catch(err => {
        faltando.forEach(u => uidsConsultadosRef.current.delete(u));
        console.error('Erro ao consultar contas de login:', err);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [souAdmin, painelAcessoAberto, gruposAcessoPortal, selecaoAcessoManual]);

  // Conta sugerida quando há mais de uma: a que fez login mais recentemente.
  const contaSugerida = (uids) => {
    if (uids.length <= 1) return uids[0] || '';
    return [...uids].sort((a, b) =>
      new Date(contasLogin[b]?.ultimoLogin || 0) - new Date(contasLogin[a]?.ultimoLogin || 0)
    )[0];
  };

  const unificarAcesso = async (chave, itens, { silencioso = false } = {}) => {
    const uids = [...new Set(itens.map(i => i.uid).filter(Boolean))];
    const escolha = escolhaAcesso[chave] || {};
    const modoNova = uids.length === 0 || escolha.modo === 'nova';
    const corpo = { acao: 'unificar', agendamentoIds: itens.map(i => i.id) };
    if (modoNova) {
      const email = (escolha.email || '').trim();
      if (!email) {
        setMensagemAcesso({ tipo: 'erro', texto: `${itens[0].nome}: informe o e-mail de login do aluno.` });
        return false;
      }
      corpo.email = email;
      corpo.senha = escolha.senha || '';
    } else {
      corpo.uid = escolha.uid || contaSugerida(uids);
    }
    setCorrigindoAcesso(chave);
    try {
      let d;
      try {
        d = await chamarApiAcesso(corpo);
      } catch (errPrimeira) {
        if (errPrimeira.codigo !== 'COMPARTILHADO' || silencioso) throw errPrimeira;
        if (!window.confirm(`${errPrimeira.message}\n\nOK = aprovar o mesmo e-mail pra esses alunos (cada um vê as aulas de todos nesse login).`)) {
          setMensagemAcesso({ tipo: 'erro', texto: `${itens[0].nome}: nada foi alterado.` });
          return false;
        }
        d = await chamarApiAcesso({ ...corpo, confirmarCompartilhado: true });
      }
      if (!silencioso) {
        const partes = [`${d.aulasCorrigidas} aula(s)`];
        if (d.presencasCorrigidas) partes.push(`${d.presencasCorrigidas} presença(s)`);
        if (d.avaliacoesCorrigidas) partes.push(`${d.avaliacoesCorrigidas} avaliação(ões)`);
        setMensagemAcesso({
          tipo: 'ok',
          texto: `${itens[0].nome}: ${partes.join(', ')} ligada(s) ao mesmo login${d.contaCriada ? ' (conta nova criada)' : ''}${d.compartilhado ? ' — e-mail compartilhado aprovado' : ''}. Agora todas aparecem no portal.`
        });
      }
      setEscolhaAcesso(prev => { const novo = { ...prev }; delete novo[chave]; return novo; });
      if (chave === 'manual') { setSelecaoAcessoManual([]); setBuscaAcessoManual(''); }
      return true;
    } catch (err) {
      setMensagemAcesso({ tipo: 'erro', texto: `${itens[0].nome}: ${err.message}` });
      return false;
    } finally {
      setCorrigindoAcesso(null);
    }
  };

  // Corrige de uma vez só os casos sem dúvida: mesmo nome + mesmo telefone, e só UMA
  // conta de login envolvida (as outras aulas só estavam sem uid).
  const corrigirCasosClaros = async () => {
    const claros = gruposAcessoPortal.divergentes.filter(g => g.obvio);
    if (claros.length === 0) return;
    if (!window.confirm(`Ligar ao login certo as aulas de ${claros.length} aluno(s) (mesmo nome + telefone, só uma conta de login)? Nada é apagado.`)) return;
    let ok = 0;
    for (const g of claros) {
      if (await unificarAcesso(g.chave, g.itens, { silencioso: true })) ok += 1;
    }
    setMensagemAcesso({
      tipo: ok === claros.length ? 'ok' : 'erro',
      texto: `${ok} de ${claros.length} aluno(s) corrigido(s).${ok < claros.length ? ' Os que falharam continuam na lista — tente um por um.' : ''}`
    });
  };

  const aprovarCompartilhamento = async (grupo) => {
    setCorrigindoAcesso(`comp-${grupo.uid}`);
    try {
      await Promise.all(grupo.itens
        .filter(i => i.compartilhamentoAprovado !== true)
        .map(i => updateDoc(doc(db, 'agendamentos', i.id), { compartilhamentoAprovado: true })));
      setMensagemAcesso({ tipo: 'ok', texto: `E-mail compartilhado aprovado: ${grupo.alunos.map(a => a[0].nome).join(', ')}.` });
    } catch (err) {
      console.error('Erro ao aprovar e-mail compartilhado:', err);
      setMensagemAcesso({ tipo: 'erro', texto: 'Erro ao salvar a aprovação. Tente novamente.' });
    } finally {
      setCorrigindoAcesso(null);
    }
  };

  // Tira UM aluno do login compartilhado (as aulas dele ficam sem login — nada é apagado).
  const tirarDoEmailCompartilhado = async (grupo, aulasDoAluno) => {
    const nome = aulasDoAluno[0].nome;
    if (!window.confirm(`Tirar ${nome} deste e-mail? As aulas dele continuam cadastradas, só ficam sem login — depois defina um e-mail próprio em "Alunos sem login".`)) return;
    setCorrigindoAcesso(`comp-${grupo.uid}`);
    try {
      await chamarApiAcesso({ acao: 'desvincular', agendamentoIds: aulasDoAluno.map(i => i.id) });
      setMensagemAcesso({ tipo: 'ok', texto: `${nome} saiu desse e-mail. Ele aparece agora em "Alunos sem login".` });
    } catch (err) {
      setMensagemAcesso({ tipo: 'erro', texto: `${nome}: ${err.message}` });
    } finally {
      setCorrigindoAcesso(null);
    }
  };

  const renderCompartilhado = (grupo) => {
    const conta = contasLogin[grupo.uid];
    const ocupado = corrigindoAcesso !== null;
    return (
      <div key={grupo.uid} className={`bg-white border rounded-lg p-3 space-y-2 ${grupo.pendente ? 'border-amber-200' : 'border-slate-200'}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p className="text-xs font-bold text-slate-800">
            {conta ? (conta.email || 'sem e-mail') : 'carregando…'}
            <span className="font-normal text-slate-500"> · {grupo.alunos.length} alunos neste e-mail</span>
          </p>
          {grupo.pendente && (
            <button
              onClick={() => aprovarCompartilhamento(grupo)}
              disabled={ocupado}
              className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-3 py-1.5 rounded text-xs font-medium transition inline-flex items-center gap-1 shrink-0"
            >
              <CheckCircle className="w-3.5 h-3.5" /> {corrigindoAcesso === `comp-${grupo.uid}` ? 'Salvando…' : 'Aprovar e-mail compartilhado'}
            </button>
          )}
        </div>
        {grupo.alunos.map(aulas => (
          <div key={aulas[0].id} className="bg-slate-50 border border-slate-200 rounded px-2 py-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-xs">
              <p className="font-medium text-slate-700">
                {aulas[0].nome}{aulas[0].telefone ? ` · ${aulas[0].telefone}` : ''}
                {grupo.pendente && aulas.some(i => i.compartilhamentoAprovado !== true) && (
                  <span className="ml-1.5 text-[10px] font-semibold uppercase bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">novo</span>
                )}
              </p>
              {aulas.map(item => <p key={item.id} className="text-slate-500">{descreverAula(item)}</p>)}
            </div>
            <button
              onClick={() => tirarDoEmailCompartilhado(grupo, aulas)}
              disabled={ocupado}
              className="bg-white hover:bg-red-50 disabled:opacity-50 border border-red-200 text-red-600 px-2.5 py-1 rounded text-xs font-medium transition shrink-0"
            >
              Tirar deste e-mail
            </button>
          </div>
        ))}
      </div>
    );
  };

  // Bloco "qual login manter" — usado nos casos detectados e na correção manual.
  const renderEscolhaConta = (chave, itens) => {
    const uids = [...new Set(itens.map(i => i.uid).filter(Boolean))];
    const escolha = escolhaAcesso[chave] || {};
    const modoNova = uids.length === 0 || escolha.modo === 'nova';
    const uidAtual = escolha.uid || contaSugerida(uids);
    const atualizar = (campos) => setEscolhaAcesso(prev => ({ ...prev, [chave]: { ...(prev[chave] || {}), ...campos } }));
    const ocupado = corrigindoAcesso !== null;
    return (
      <div className="space-y-2">
        {uids.length > 0 && (
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase text-slate-500">Login que vai ficar com todas as aulas</p>
            {uids.map(uid => {
              const conta = contasLogin[uid];
              const qtd = itens.filter(i => i.uid === uid).length;
              return (
                <label key={uid} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="radio"
                    name={`conta-${chave}`}
                    checked={!modoNova && uidAtual === uid}
                    onChange={() => atualizar({ modo: 'conta', uid })}
                  />
                  <span>
                    <span className="font-medium">{conta ? (conta.inexistente ? 'conta apagada' : conta.email || 'sem e-mail') : 'carregando…'}</span>
                    <span className="text-slate-400"> · último acesso: {conta && !conta.inexistente ? formatarDataCurta(conta.ultimoLogin) : '—'} · {qtd} aula(s) nesta conta</span>
                  </span>
                </label>
              );
            })}
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input type="radio" name={`conta-${chave}`} checked={modoNova} onChange={() => atualizar({ modo: 'nova' })} />
              <span>Usar outro e-mail (cria a conta se não existir)</span>
            </label>
          </div>
        )}
        {modoNova && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="email"
              placeholder="E-mail de login do aluno"
              value={escolha.email || ''}
              onChange={(e) => atualizar({ email: e.target.value })}
              className="px-2.5 py-1.5 border border-slate-300 rounded text-xs"
            />
            <input
              type="text"
              placeholder="Senha (mín. 6) — opcional se o e-mail já tem conta"
              value={escolha.senha || ''}
              onChange={(e) => atualizar({ senha: e.target.value })}
              className="px-2.5 py-1.5 border border-slate-300 rounded text-xs"
            />
          </div>
        )}
        <button
          onClick={() => unificarAcesso(chave, itens)}
          disabled={ocupado || itens.length === 0}
          className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-3 py-1.5 rounded text-xs font-medium transition inline-flex items-center gap-1"
        >
          <KeyRound className="w-3.5 h-3.5" />
          {corrigindoAcesso === chave ? 'Corrigindo…' : (modoNova && uids.length === 0 ? 'Criar acesso e ligar as aulas' : 'Ligar todas as aulas a este login')}
        </button>
      </div>
    );
  };

  return { painelAcessoAberto, setPainelAcessoAberto, contasLogin, setContasLogin, escolhaAcesso, setEscolhaAcesso, corrigindoAcesso, setCorrigindoAcesso, mensagemAcesso, setMensagemAcesso, buscaAcessoManual, setBuscaAcessoManual, selecaoAcessoManual, setSelecaoAcessoManual, mostrarSemLogin, setMostrarSemLogin, mostrarCompartilhadosAprovados, setMostrarCompartilhadosAprovados, uidsConsultadosRef, gruposDuplicados, aprovarGrupoDuplicado, gruposAcessoPortal, alunosAcessoManual, chamarApiAcesso, contaSugerida, unificarAcesso, corrigirCasosClaros, aprovarCompartilhamento, tirarDoEmailCompartilhado, renderCompartilhado, renderEscolhaConta };
}
