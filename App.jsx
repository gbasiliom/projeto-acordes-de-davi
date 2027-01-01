import React, { useState, useEffect, useMemo, useRef } from 'react';
import { BookOpen, Calendar, Clock, Music, Guitar, User, LogIn, LogOut, CheckCircle, AlertTriangle, Users, MapPin, Trash2, Settings, PlusCircle, Upload, FileText, CheckSquare, Square, DollarSign, Award, Printer, Download, KeyRound, Pencil, ClipboardList, TrendingUp, Mail, ShieldCheck, Star, ChevronDown } from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence, sendPasswordResetEmail } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, query, where, onSnapshot, addDoc, deleteDoc, doc, setDoc, updateDoc, runTransaction } from 'firebase/firestore';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import {
  normalizarTexto, slugificarPolo, interpretarDiaTurma, paraDataLocal, paraISO, gerarDatasDaTurma, calcularVencimentoPeriodico, calcularVencimentoPorAulas, formatarDataCalendario, prazoFaltaAutomaticaPassou, VALOR_PACOTE_POR_POLO, VALOR_PACOTE_PADRAO_OUTROS, numParcelasDoPolo, cicloVencimentoDiasDoPolo, individualUsaCicloDoPolo, VALOR_AULA_POR_POLO, VALOR_AULA_INDIVIDUAL_PADRAO, REGRAS_COBRANCA, blocosDeQuinzena, calcularCobrancasPorChamada, valorSugeridoRecibo, formatarBRL,
  CICLO_VENCIMENTO_DIAS_POR_POLO, MINUTOS_TOLERANCIA_FALTA_AUTOMATICA, PARCELAS_POR_POLO, dataBrIso, diagnosticarVagas
} from './regras.mjs';

// E-mail que tem acesso de administrador. Todo outro login vira "aluno".
const ADMIN_EMAIL = 'auladeinstrumentosmusicais2026@gmail.com';

// Polos padrão — usados só como "semente" pra popular a coleção "polos" do Firestore
// na primeira vez (botão "Restaurar polos padrão" na aba Horários). A partir daí, quem
// manda na lista de polos é o admin, pela tela — não mais o código (igual já funciona
// pra grade de turmas/horários).
const POLOS_PADRAO = [
  { id: 'saoluiz', nome: 'São Luiz', descricao: 'Aulas quinzenais — Violão às sextas, Bateria aos sábados.' },
  { id: 'matafria', nome: 'Mata Fria / Penha do Côco', descricao: 'Bateria pela manhã e Violão à tarde, conforme a agenda de São Luiz.' },
  { id: 'chale', nome: 'Chalé', descricao: 'Aulas de Violão aos domingos (quinzenal).' },
  // Igreja Tabernáculo, na localidade de Penha do Côco — um polo totalmente separado
  // de "Mata Fria / Penha do Côco" (não tem nada a ver com ele, mesmo os nomes
  // parecendo iguais; "Pé do Coco" era escrita errada, o nome certo é "Penha do Côco").
  { id: 'penhadococo', nome: 'Igreja Tabernáculo (Penha do Côco)', descricao: 'Igreja Tabernáculo — pacote fechado mensal.' },
  // Vem do "Planejamento Financeiro das Aulas de Música por Polo" (Google Docs).
  { id: 'agualimpa', nome: 'Água Limpa', descricao: 'Igreja Assembleia de Deus — pacote fechado mensal.' }
];

// Reduz um texto a só letras/números minúsculos, sem espaço/acento/pontuação
// Lista de tipos de instrumento "padrão" — sempre existem, mesmo que a coleção
// "instrumentos" do Firestore esteja vazia (app recém-publicado). O admin pode
// renomear, remover ou adicionar outros na aba Configurações > Tipos de Instrumento —
// essa lista aqui não precisa ser editada à mão de novo por isso.
const INSTRUMENTOS_PADRAO = [
  { id: 'violao', nome: 'Turma de Violão', Icone: Guitar },
  { id: 'bateria', nome: 'Turma de Bateria', Icone: Music },
  { id: 'banda', nome: 'Turma de Banda', Icone: Users },
  { id: 'guitarra', nome: 'Turma de Guitarra', Icone: Guitar },
  { id: 'teclado', nome: 'Turma de Teclado', Icone: Music },
  { id: 'baixo', nome: 'Turma de Baixo', Icone: Music }
];

// Funções possíveis de um integrante da Turma de Banda (aba "Banda", admin) — lista
// fixa, editável aqui no código se precisar mudar. Guardada direto no documento do
// POLO (não no cadastro do aluno) porque "polos" é de leitura pública no Firestore —
// assim a lista aparece tanto no Portal do Aluno quanto no Portal da Igreja sem
// precisar de nenhuma regra de segurança nova.
const FUNCOES_BANDA = ['Vocal', 'Guitarra', 'Baixo', 'Bateria', 'Teclado', 'Backing Vocal', 'Outro'];

// Nome "curto" de um instrumento (sem o "Turma de" na frente) a partir do id salvo no
// cadastro/turma — usado em telas que só precisam mostrar "Violão"/"Bateria"/"Banda",
// e sempre olhando a lista INSTRUMENTOS (nunca um if/else fixo), pra funcionar sozinho
// se um instrumento novo for adicionado no futuro.
const nomeInstrumento = (id, lista = INSTRUMENTOS_PADRAO) => lista.find(i => i.id === id)?.nome.replace('Turma de ', '') || id || '';


// --- Horários por polo ---
const HORARIOS_SAO_LUIZ = [
  { label: '08:00 - 08:40', value: '08:00' }, { label: '08:40 - 09:20', value: '08:40' },
  { label: '09:20 - 10:00', value: '09:20' }, { label: '10:00 - 10:40', value: '10:00' },
  { label: '10:40 - 11:20', value: '10:40' }, { label: '11:20 - 12:00', value: '11:20' },
  { label: '12:00 - 12:40', value: '12:00' }, { label: '12:40 - 13:20', value: '12:40' }
];
const HORARIOS_MATAFRIA_QUARTA = [
  { label: '07:00 - 07:40', value: '07:00' }, { label: '07:40 - 08:20', value: '07:40' },
  { label: '08:20 - 09:00', value: '08:20' }, { label: '09:00 - 09:40', value: '09:00' },
  { label: '09:40 - 10:20', value: '09:40' }, { label: '10:20 - 11:00', value: '10:20' },
  { label: '11:00 - 11:40', value: '11:00' }
];
const HORARIOS_MATAFRIA_SABADO_MANHA = [
  { label: '08:00 - 08:40', value: '08:00' }, { label: '08:40 - 09:20', value: '08:40' },
  { label: '09:20 - 10:00', value: '09:20' }, { label: '10:00 - 10:40', value: '10:00' },
  { label: '10:40 - 11:20', value: '10:40' }, { label: '11:20 - 12:00', value: '11:20' }
];
const HORARIOS_MATAFRIA_SABADO_TARDE_A = [
  { label: '14:00 - 14:40', value: '14:00' }, { label: '14:40 - 15:20', value: '14:40' },
  { label: '15:20 - 16:00', value: '15:20' }, { label: '16:00 - 16:40', value: '16:00' }
];
const HORARIOS_MATAFRIA_SABADO_TARDE_B = [
  { label: '13:00 - 13:40', value: '13:00' }, { label: '13:40 - 14:20', value: '13:40' },
  { label: '14:20 - 15:00', value: '14:20' }, { label: '15:00 - 15:40', value: '15:00' },
  { label: '15:40 - 16:20', value: '15:40' }, { label: '16:20 - 17:00', value: '16:20' }
];
const HORARIOS_CHALE = [
  { label: '11:00 - 11:40', value: '11:00' }, { label: '11:40 - 12:20', value: '11:40' },
  { label: '12:55 - 13:35', value: '12:55' }, { label: '13:35 - 14:15', value: '13:35' },
  { label: '14:15 - 14:55', value: '14:15' }
];

// Grade padrão inicial — usada só como "semente" pra popular a coleção "turmas" do
// Firestore na primeira vez (botão "Restaurar grade padrão" na aba Horários). A partir
// daí, quem manda na grade de horários é o admin, pela tela — não mais o código.
const GRADE_PADRAO = [
  { local: 'saoluiz', instrumento: 'violao', dia: 'Sexta (Quinzenal)', horarios: HORARIOS_SAO_LUIZ },
  { local: 'saoluiz', instrumento: 'bateria', dia: 'Sábado (Quinzenal - Semana A)', horarios: HORARIOS_SAO_LUIZ },
  { local: 'matafria', instrumento: 'bateria', dia: 'Quarta-feira', horarios: HORARIOS_MATAFRIA_QUARTA },
  { local: 'matafria', instrumento: 'bateria', dia: 'Sábado (Quinzenal - Semana B)', horarios: HORARIOS_MATAFRIA_SABADO_MANHA },
  { local: 'matafria', instrumento: 'violao', dia: 'Sábado (Tarde - Semana A)', horarios: HORARIOS_MATAFRIA_SABADO_TARDE_A },
  { local: 'matafria', instrumento: 'violao', dia: 'Sábado (Tarde - Semana B)', horarios: HORARIOS_MATAFRIA_SABADO_TARDE_B },
  { local: 'chale', instrumento: 'violao', dia: 'Domingo (Quinzenal)', horarios: HORARIOS_CHALE }
];

const firebaseConfig = {
  apiKey: "AIzaSyDmT6qtTaCYAmYpCiZWQMPavmGE9wSmqlo",
  authDomain: "acordes-de-davi.firebaseapp.com",
  projectId: "acordes-de-davi",
  storageBucket: "acordes-de-davi.firebasestorage.app",
  messagingSenderId: "226243463669",
  appId: "1:226243463669:web:6a9ac7d10dd5f25f48f8bc",
  measurementId: "G-2XMXYQGRT7"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

// Firestore com cache offline: guarda no próprio aparelho os dados que já foram
// carregados (turmas, alunos, pagamentos etc.) e permite continuar USANDO o app sem
// internet — tanto pra ver o que já tinha carregado quanto pra fazer ações (como marcar
// presença numa aula). Toda ação feita offline fica guardada localmente e é enviada pro
// banco de dados automaticamente assim que a internet voltar, sem precisar refazer nada.
// "persistentMultipleTabManager" evita erro quando a pessoa abre o sistema em mais de
// uma aba/janela ao mesmo tempo no mesmo aparelho.
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});

// Login guardado no aparelho (em vez de só "por sessão") — precisa ficar logado sem
// precisar de internet pra entrar de novo, já que tanto o professor quanto os alunos usam
// o app em lugares sem acesso à internet. Com isso, uma vez que a pessoa loga (isso ainda
// precisa de internet na primeira vez), o app continua reconhecendo o login mesmo depois
// de fechado/reaberto, com ou sem internet.
// Importante: como o login agora NÃO fecha sozinho, em um aparelho/computador usado por
// várias pessoas diferentes (admin, professor, alunos) é preciso clicar em "Sair da Conta"
// antes de entregar o aparelho pra outra pessoa usar — senão ela continua vendo a conta
// de quem usou por último.
setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.error('Erro ao configurar a persistência do login:', err);
});

// Lista de cobranças por chamada de um aluno (ou de um pacote de polo), na aba Pagamentos.
// Cada cobrança tem o seu próprio "pago" — é a mesma marcação usada no Financeiro.
function CobrancasDoAluno({ lista, onAlternar }) {
  const aberto = lista.filter((c) => !c.pago).reduce((t, c) => t + c.valor, 0);
  return (
    <div className="pt-3 border-t border-slate-200 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold text-slate-500 uppercase">Cobranças por chamada</p>
        <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${aberto > 0 ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}>
          {aberto > 0 ? `EM ABERTO ${formatarBRL(aberto)}` : 'EM DIA ✓'}
        </span>
      </div>
      {lista.length === 0 ? (
        <p className="text-[11px] text-slate-400">Nenhuma cobrança ainda. Ela aparece quando houver presença marcada na chamada.</p>
      ) : (
        lista.map((c) => (
          <div key={c.id} className="flex items-center justify-between gap-2 p-2 rounded-lg border border-slate-200 bg-slate-50">
            <div className="min-w-0 text-[11px]">
              <p className="font-semibold text-slate-700 truncate">{c.periodo}</p>
              <p className="text-slate-500">{formatarBRL(c.valor)}{c.pago ? ' · pago' : ' · a pagar'}</p>
            </div>
            <button
              type="button"
              onClick={() => onAlternar(c)}
              className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${c.pago ? 'bg-amber-600 hover:bg-amber-700 text-white' : 'bg-green-600 hover:bg-green-700 text-white'}`}
            >
              {c.pago ? 'Desfazer' : 'Marcar pago'}
            </button>
          </div>
        ))
      )}
    </div>
  );
}

export default function App() {
  const [agendamentos, setAgendamentos] = useState([]);
  const [vagasOcupadas, setVagasOcupadas] = useState([]);
  const [turmasCadastradas, setTurmasCadastradas] = useState([]);
  const [polosCadastrados, setPolosCadastrados] = useState([]);
  const [instrumentosCadastrados, setInstrumentosCadastrados] = useState([]);

  // Aviso de "sem internet" — aparece em cima de tudo quando o aparelho perde conexão,
  // pra deixar claro pra quem não é técnico (professor, aluno) que os dados na tela podem
  // estar desatualizados e que qualquer ação feita agora (ex.: marcar presença) vai ficar
  // guardada no aparelho e enviada pro sistema automaticamente quando a internet voltar.
  const [estaOnline, setEstaOnline] = useState(() => (
    typeof navigator === 'undefined' || typeof navigator.onLine !== 'boolean' ? true : navigator.onLine
  ));
  useEffect(() => {
    const marcarOnline = () => setEstaOnline(true);
    const marcarOffline = () => setEstaOnline(false);
    window.addEventListener('online', marcarOnline);
    window.addEventListener('offline', marcarOffline);
    return () => {
      window.removeEventListener('online', marcarOnline);
      window.removeEventListener('offline', marcarOffline);
    };
  }, []);

  // Formulário de "novo integrante" da aba Banda — um rascunho por polo (nome +
  // função), só some/reseta depois de clicar em "Adicionar".
  const [formNovoIntegranteBanda, setFormNovoIntegranteBanda] = useState({});

  // Vinheta de abertura (logo animado) — aparece por cima de tudo, antes de qualquer
  // tela (login, cadastro, portal), mas só UMA VEZ POR DIA por aparelho/navegador —
  // guarda a data em que apareceu no localStorage (só existe nesse navegador, não
  // sincroniza entre aparelhos) e, se já mostrou hoje, pula direto pro site.
  const [mostrarVinheta, setMostrarVinheta] = useState(() => {
    try {
      const hoje = new Date().toDateString();
      return localStorage.getItem('vinhetaVistaEm') !== hoje;
    } catch (err) {
      return true; // não deu pra checar (ex.: navegador bloqueando localStorage) — mostra normalmente
    }
  });
  const [somVinhetaAtivado, setSomVinhetaAtivado] = useState(false);
  const videoVinhetaRef = useRef(null);

  // Marca "já mostrou hoje" no momento em que decide mostrar — mesmo que a pessoa
  // pule (clique em "Pular") antes do vídeo acabar, já contou como "viu hoje".
  useEffect(() => {
    if (!mostrarVinheta) return;
    try { localStorage.setItem('vinhetaVistaEm', new Date().toDateString()); } catch (err) { /* localStorage bloqueado — sem problema, só volta a mostrar toda vez */ }
  }, []);

  // Tenta tocar COM som direto, sem esperar clique — funciona sozinho em boa parte
  // dos navegadores/situações (o Chrome, por exemplo, libera autoplay com som pra
  // quem já assistiu vídeo com som nesse site antes). Isso NÃO é algo que o código
  // decide: é uma política de segurança do próprio navegador contra vídeo/anúncio
  // abrindo com som sem a pessoa pedir — o que der pra fazer daqui é tentar primeiro
  // com som e, só se o navegador recusar (a Promise de video.play() é rejeitada),
  // cair pro mudo automaticamente com o botão "Ativar som" à mostra (e um toque em
  // qualquer parte do vídeo também ativa o som, já que um clique da pessoa sempre é
  // permitido).
  useEffect(() => {
    if (!mostrarVinheta) return;
    const video = videoVinhetaRef.current;
    if (!video) return;
    video.muted = false;
    const tentativa = video.play();
    if (tentativa && typeof tentativa.then === 'function') {
      tentativa
        .then(() => setSomVinhetaAtivado(true))
        .catch(() => {
          video.muted = true;
          setSomVinhetaAtivado(false);
          video.play().catch(() => {});
        });
    }
  }, [mostrarVinheta]);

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
  const [editandoAluno, setEditandoAluno] = useState(null);
  const [erroEdicaoAluno, setErroEdicaoAluno] = useState('');
  const [salvandoEdicaoAluno, setSalvandoEdicaoAluno] = useState(false);

  // --- Adicionar outro horário a um aluno já cadastrado (mesmo login/uid, sem recadastro) ---
  const [adicionandoHorarioPara, setAdicionandoHorarioPara] = useState(null); // { uid, nome, telefone }
  const [novoHorarioForm, setNovoHorarioForm] = useState({ local: '', instrumento: '', dia: '', horarioValue: '' });
  const [erroAdicaoHorario, setErroAdicaoHorario] = useState('');
  const [salvandoAdicaoHorario, setSalvandoAdicaoHorario] = useState(false);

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

  // --- Cadastro de Igrejas (mantenedoras que pagam o pacote de um polo) ---
  // Área nova, adicionada por cima do que já existia — não muda em nada o
  // funcionamento por aluno (aba Pagamentos / Portal do Aluno continuam iguais).
  const [igrejasCadastradas, setIgrejasCadastradas] = useState([]);

  // Presença por data (aba Pauta), avaliações de desempenho (nota livre por data,
  // dentro do cadastro do aluno) e materiais/vídeos de estudo (aba Materiais) —
  // as três coleções novas do Firestore pedidas junto com o Portal do Aluno.
  const [presencasCadastradas, setPresencasCadastradas] = useState([]);
  // Quais cobranças por chamada já foram marcadas como pagas (coleção "cobrancas", só admin).
  const [cobrancasPagas, setCobrancasPagas] = useState({});
  const [cobrancasDocs, setCobrancasDocs] = useState([]);
  const [aulasExtras, setAulasExtras] = useState([]);
  const [novaAulaExtra, setNovaAulaExtra] = useState({});
  // Pix (QR code) de uma cobrança por chamada: { id, qrCode, qrCodeBase64, valor }.
  const [pixCobranca, setPixCobranca] = useState(null);
  const [gerandoPixCobranca, setGerandoPixCobranca] = useState(null);
  const [avaliacoesCadastradas, setAvaliacoesCadastradas] = useState([]);
  const [materiaisCadastrados, setMateriaisCadastrados] = useState([]);
  const [datasSelecionadasPauta, setDatasSelecionadasPauta] = useState({});
  // Filtro de polo na aba Chamada ('todos' ou o id de um polo).
  const [filtroLocalPauta, setFiltroLocalPauta] = useState('todos');
  // Filtro de instrumento na aba Chamada ('todos' ou o id do instrumento).
  const [filtroInstrumentoPauta, setFiltroInstrumentoPauta] = useState('todos');
  const [novoMaterial, setNovoMaterial] = useState({ titulo: '', tipo: 'PDF', instrumento: 'todos', link: '' });
  const [erroMaterial, setErroMaterial] = useState('');
  const [salvandoMaterial, setSalvandoMaterial] = useState(false);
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

  // --- Despesas e metas de faturamento (aba Financeiro) — dados sensíveis, só o admin lê/edita ---
  const [despesasCadastradas, setDespesasCadastradas] = useState([]);
  const [metasCadastradas, setMetasCadastradas] = useState([]);
  const [novaDespesa, setNovaDespesa] = useState({ data: '', descricao: '', valor: '', categoria: '', poloId: '' });
  const [salvandoDespesa, setSalvandoDespesa] = useState(false);
  const [novaMeta, setNovaMeta] = useState({ poloId: '', mes: '', valorMeta: '' });
  const [salvandoMeta, setSalvandoMeta] = useState(false);

  // --- Relatórios (aba Relatórios) ---
  const [abaRelatorio, setAbaRelatorio] = useState('financeiro'); // financeiro | chamada | pagamentos | alunos
  const [relatorioMesFiltro, setRelatorioMesFiltro] = useState(new Date().toISOString().slice(0, 7)); // 'YYYY-MM' — usado nos relatórios de Financeiro e Chamada
  const [relatorioPoloFiltro, setRelatorioPoloFiltro] = useState(''); // '' = todos os polos — usado nos 4 relatórios
  const [relatorioInstrumentoFiltro, setRelatorioInstrumentoFiltro] = useState(''); // '' = todos — Chamada, Pagamentos e Geral de Alunos
  const [gerandoPdfRelatorio, setGerandoPdfRelatorio] = useState(false);
  const relatorioConteudoRef = useRef(null); // aponta pro cartão do relatório visível agora (só um fica visível por vez)
  const [relatorioAlunoFiltro, setRelatorioAlunoFiltro] = useState(''); // '' = resumo de todos — aba "Aulas por Aluno"
  const [relatorioAulasTodoPeriodo, setRelatorioAulasTodoPeriodo] = useState(false); // true = ignora o mês e mostra tudo

  // --- Cadastro do proprietário/emissor (aba Configurações) — nome, CPF e endereço
  // que passam a aparecer no recibo de pagamento, pra você poder usar o recibo pra
  // controle fiscal. Fica salvo num único documento no Firestore
  // (configuracoes/proprietario) e é editável só por você, na aba Configurações.
  const [dadosProprietario, setDadosProprietario] = useState({ nome: '', cpf: '', endereco: '' });
  // Vira true assim que a PRIMEIRA resposta do Firestore pra esses dados chega (com ou
  // sem dados salvos) — usado pra saber quando é seguro gerar o PDF do recibo sem
  // arriscar pegar esse bloco ainda vazio (ver useEffect de baixarPdfRecibo).
  const [proprietarioCarregado, setProprietarioCarregado] = useState(false);
  // Cópia desse mesmo "carregou ou não" num ref (em vez de só o state) pra
  // baixarPdfRecibo poder ESPERAR o valor mais atual dentro de uma função comum
  // (o state, por si só, ficaria "congelado" com o valor de quando o botão foi
  // desenhado na tela, não com o valor mais recente).
  const proprietarioCarregadoRef = useRef(false);
  useEffect(() => { proprietarioCarregadoRef.current = proprietarioCarregado; }, [proprietarioCarregado]);
  const [formProprietario, setFormProprietario] = useState({ nome: '', cpf: '', endereco: '' });
  // O FORMULÁRIO (o que aparece nos campos da aba Configurações) nunca era preenchido
  // com o que já estava salvo — sempre abria em branco, mesmo com os dados já
  // cadastrados antes. Isso enganava (parecia que "os dados tinham desaparecido"),
  // e tinha um risco sério: clicar em "Salvar Dados" com os campos em branco
  // sobrescrevia o cadastro real com nada. Esse efeito copia pro formulário o que
  // realmente está salvo, sempre que esse dado chegar/mudar.
  useEffect(() => {
    setFormProprietario({ nome: dadosProprietario.nome, cpf: dadosProprietario.cpf, endereco: dadosProprietario.endereco });
  }, [dadosProprietario.nome, dadosProprietario.cpf, dadosProprietario.endereco]);
  const [salvandoProprietario, setSalvandoProprietario] = useState(false);
  const [mensagemProprietario, setMensagemProprietario] = useState('');
  const [novaIgreja, setNovaIgreja] = useState({ nome: '', poloId: '', responsavel: '', telefone: '' });
  const [erroIgreja, setErroIgreja] = useState('');
  const [salvandoIgreja, setSalvandoIgreja] = useState(false);
  const [editandoIgreja, setEditandoIgreja] = useState(null);

  // --- Acesso da igreja ao Portal da Igreja (criado pelo admin, aba Igrejas) ---
  const [acessoIgrejaAberto, setAcessoIgrejaAberto] = useState(null);
  const [formAcessoIgreja, setFormAcessoIgreja] = useState({ email: '', senha: '' });
  const [erroAcessoIgreja, setErroAcessoIgreja] = useState('');
  const [salvandoAcessoIgreja, setSalvandoAcessoIgreja] = useState(false);

  const [loading, setLoading] = useState(true);
  const [abaAtiva, setAbaAtiva] = useState('painel');
  const [usuario, setUsuario] = useState(null);

  const [emailAdmin, setEmailAdmin] = useState('');
  const [senhaAdmin, setSenhaAdmin] = useState('');
  const [erroLogin, setErroLogin] = useState('');

  const [filtroLocal, setFiltroLocal] = useState('todos');
  const [filtroInstrumento, setFiltroInstrumento] = useState('todos');
  const [filtroLocalPagamentos, setFiltroLocalPagamentos] = useState('todos');

  const [alunoCertificado, setAlunoCertificado] = useState('');
  const [instrumentoCertificado, setInstrumentoCertificado] = useState('Violão');
  const [emitirCertificado, setEmitirCertificado] = useState(false);

  const [itemRecibo, setItemRecibo] = useState(null);
  const [quantidadeAulasRecibo, setQuantidadeAulasRecibo] = useState(1);
  const [valorRecibo, setValorRecibo] = useState('');
  const [gerandoPdfRecibo, setGerandoPdfRecibo] = useState(false);
  const reciboRef = useRef(null);

  // --- Pagamento via Pix, direto no site (Mercado Pago) ---
  const [pixEmAndamento, setPixEmAndamento] = useState(null); // id do agendamento com Pix aberto
  const [dadosPix, setDadosPix] = useState(null); // { qrCode, qrCodeBase64, paymentId, valor }
  const [erroPix, setErroPix] = useState('');
  const [gerandoPix, setGerandoPix] = useState(false);

  // --- Pagamento via Pix da Igreja (uma cobrança única por igreja/polo, gerada
  // pelo admin — separado do Pix por aluno acima, que continua existindo igual) ---
  const [igrejaComPixAberto, setIgrejaComPixAberto] = useState(null); // id da igreja com Pix aberto
  const [igrejaAlunoExpandido, setIgrejaAlunoExpandido] = useState(null); // id do agendamento com histórico/avaliações abertos no Portal da Igreja
  const [dadosPixIgreja, setDadosPixIgreja] = useState(null);
  const [erroPixIgreja, setErroPixIgreja] = useState('');
  const [gerandoPixIgreja, setGerandoPixIgreja] = useState(false);

  // --- Assistente de cadastro e agendamento (aluno) ---
  const [poloSelecionado, setPoloSelecionado] = useState('');
  const [instrumentoSelecionado, setInstrumentoSelecionado] = useState('');
  const [vagaSelecionada, setVagaSelecionada] = useState('');
  const [dadosAluno, setDadosAluno] = useState({ nome: '', telefone: '', email: '', senha: '' });
  const [erroAgendamento, setErroAgendamento] = useState('');
  const [salvandoAgendamento, setSalvandoAgendamento] = useState(false);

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

  const [mensagemSucesso, setMensagemSucesso] = useState('');
  const [mensagemImportacao, setMensagemImportacao] = useState('');

  const souAdmin = !!(usuario && !usuario.isAnonymous && usuario.email === ADMIN_EMAIL);
  // Uma conta é "igreja" quando o uid dela está gravado em algum documento de "igrejas"
  // (feito pela função serverless que cria o acesso) — precisa ser checado antes de
  // "aluno", porque senão a conta da igreja cairia no Portal do Aluno por engano.
  const souIgreja = !!(usuario && !usuario.isAnonymous && !souAdmin && igrejasCadastradas.some(i => i.uid === usuario.uid));
  const souAluno = !!(usuario && !usuario.isAnonymous && usuario.email !== ADMIN_EMAIL && !souIgreja);
  // Igreja logada (Portal da Igreja) e o polo que ela mantém — precisa estar calculado
  // aqui em cima (e não só mais abaixo, perto de onde era usado antes) porque o efeito
  // que busca agendamentos/presenças/avaliações, logo a seguir, precisa do poloId dela
  // pra montar o filtro certo da busca.
  const minhaIgreja = usuario ? igrejasCadastradas.find(i => i.uid === usuario.uid) : null;

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (user && !user.isAnonymous) {
        setUsuario(user);
      } else {
        setUsuario(null);
        try {
          await signInAnonymously(auth);
        } catch (err) {
          console.error("Erro na autenticação anônima:", err);
        }
      }
    });

    // Coleção pública só com "esse horário está ocupado" — sem nenhum dado do aluno.
    const unsubVagas = onSnapshot(collection(db, 'vagas'), (snapshot) => {
      setVagasOcupadas(snapshot.docs.map(d => d.id));
    }, (error) => {
      console.error("Erro ao buscar vagas ocupadas:", error);
    });

    // Grade de turmas (polo + instrumento + dia + horários) — pública pra leitura,
    // só o admin pode criar/editar/remover. É o que decide quais horários aparecem
    // pro aluno escolher no cadastro.
    const unsubTurmas = onSnapshot(collection(db, 'turmas'), (snapshot) => {
      setTurmasCadastradas(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (error) => {
      console.error("Erro ao buscar turmas:", error);
    });

    // Lista de polos (locais de ensino) — pública pra leitura, só o admin pode
    // criar/editar/remover. É o que decide quais polos aparecem pro aluno escolher.
    const unsubPolos = onSnapshot(collection(db, 'polos'), (snapshot) => {
      setPolosCadastrados(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (error) => {
      console.error("Erro ao buscar polos:", error);
    });

    // Lista de tipos de instrumento — pública pra leitura, só o admin pode
    // criar/editar/remover. Mesma lógica de "polos": os tipos padrão (violão, bateria,
    // banda, guitarra, teclado, baixo) sempre aparecem, e essa coleção só guarda
    // edições/remoções deles ou tipos novos criados pelo admin.
    const unsubInstrumentos = onSnapshot(collection(db, 'instrumentos'), (snapshot) => {
      setInstrumentosCadastrados(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (error) => {
      console.error("Erro ao buscar instrumentos:", error);
    });

    // Lista de igrejas cadastradas (mantenedoras de pacote) — pública pra leitura,
    // só o admin pode criar/editar/remover (mesma regra de polos/turmas).
    const unsubIgrejas = onSnapshot(collection(db, 'igrejas'), (snapshot) => {
      setIgrejasCadastradas(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (error) => {
      console.error("Erro ao buscar igrejas:", error);
    });

    // Materiais/vídeos de estudo — pública pra leitura (qualquer aluno logado vê a lista).
    const unsubMateriais = onSnapshot(collection(db, 'materiais'), (snapshot) => {
      setMateriaisCadastrados(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (error) => {
      console.error("Erro ao buscar materiais:", error);
    });

    // Dados do proprietário/emissor (nome, CPF, endereço) que aparecem no recibo —
    // documento único, precisa de login (qualquer papel) pra ler, só o admin edita.
    const unsubProprietario = onSnapshot(doc(db, 'configuracoes', 'proprietario'), (snap) => {
      if (snap.exists()) {
        const dados = snap.data();
        setDadosProprietario({ nome: dados.nome || '', cpf: dados.cpf || '', endereco: dados.endereco || '' });
      }
      setProprietarioCarregado(true);
    }, (error) => {
      console.error("Erro ao buscar dados do proprietário:", error);
      setProprietarioCarregado(true);
    });

    return () => {
      unsubAuth();
      unsubVagas();
      unsubTurmas();
      unsubPolos();
      unsubInstrumentos();
      unsubIgrejas();
      unsubMateriais();
      unsubProprietario();
    };
  }, []);

  // Agendamentos, presenças e avaliações dependem de QUEM está pedindo (a regra do
  // Firestore só libera pra dono do registro, pra igreja do polo, ou pro admin) — por
  // isso, diferente das coleções públicas acima, essas três só são buscadas DEPOIS que
  // o login termina de resolver, e são buscadas DE NOVO sempre que o login mudar (login,
  // logout, virar outra conta). Sem isso tinha uma corrida: a busca começava assim que a
  // página abria, muitas vezes antes do Firebase terminar de restaurar a sessão salva —
  // se a busca acontecesse nesse instante ainda sem login válido, ela era recusada e
  // NUNCA tentava de novo, mesmo depois do login terminar de carregar. Era exatamente
  // isso que fazia o Portal do Aluno aparecer vazio só depois de atualizar a página (e
  // funcionar normalmente navegando dentro do app sem recarregar, porque aí o login já
  // estava resolvido de antes).
  useEffect(() => {
    if (!usuario) {
      setLoading(false);
      setAgendamentos([]);
      setPresencasCadastradas([]);
      setCobrancasPagas({});
      setAvaliacoesCadastradas([]);
      return;
    }

    // A causa de verdade do Portal ficar vazio NÃO era só a corrida de tempo (já
    // corrigida acima, buscando só depois do login resolver) — era a FORMA da busca.
    // A regra do Firestore só libera cada agendamento/presença/avaliação pro dono
    // (uid), pra igreja daquele polo (local == poloId), ou pro admin — e o Firestore
    // recusa uma busca "sem filtro nenhum" (pega a coleção inteira) sempre que ela não
    // conseguir garantir essa regra pra QUALQUER documento que pudesse existir ali, não
    // importa quão certo esteja o login. Então, mesmo com o login perfeito, a busca sem
    // filtro nunca ia funcionar pra aluno/igreja — só funcionava (por acidente) pro
    // admin, porque a parte da regra dele não depende do conteúdo do documento. A busca
    // agora usa o MESMO filtro que a regra exige: sem filtro pro admin (a regra libera
    // geral), filtrando por "uid" pro aluno, e filtrando por "local" (o polo) pra igreja.
    let filtroAgendamentos = collection(db, 'agendamentos');
    let filtroPresencas = collection(db, 'presencas');
    let filtroAvaliacoes = collection(db, 'avaliacoes');

    if (!souAdmin) {
      if (souIgreja) {
        if (!minhaIgreja?.poloId) {
          // Ainda não sabemos o polo dessa igreja (lista de igrejas ainda carregando)
          // — espera a próxima passada deste efeito, em vez de arriscar uma busca sem
          // filtro que a regra recusaria.
          setLoading(false);
          return;
        }
        filtroAgendamentos = query(collection(db, 'agendamentos'), where('local', '==', minhaIgreja.poloId));
        filtroPresencas = query(collection(db, 'presencas'), where('local', '==', minhaIgreja.poloId));
        filtroAvaliacoes = query(collection(db, 'avaliacoes'), where('local', '==', minhaIgreja.poloId));
      } else {
        filtroAgendamentos = query(collection(db, 'agendamentos'), where('uid', '==', usuario.uid));
        filtroPresencas = query(collection(db, 'presencas'), where('uid', '==', usuario.uid));
        filtroAvaliacoes = query(collection(db, 'avaliacoes'), where('uid', '==', usuario.uid));
      }
    }

    const unsubAgendamentos = onSnapshot(filtroAgendamentos, (snapshot) => {
      setAgendamentos(snapshot.docs.map(docItem => ({ id: docItem.id, ...docItem.data() })));
      setLoading(false);
    }, (error) => {
      console.error("Erro ao buscar agendamentos do Firestore:", error);
      setLoading(false);
    });

    const unsubPresencas = onSnapshot(filtroPresencas, (snapshot) => {
      setPresencasCadastradas(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (error) => {
      console.error("Erro ao buscar presenças:", error);
    });

    const unsubCobrancas = souAdmin
      ? onSnapshot(collection(db, 'cobrancas'), (snapshot) => {
          const mapa = {};
          snapshot.docs.forEach((d) => { mapa[d.id] = !!d.data().pago; });
          setCobrancasPagas(mapa);
          setCobrancasDocs(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
        }, (error) => {
          console.error("Erro ao buscar cobranças:", error);
        })
      : null;

    const unsubAulasExtras = souAdmin
      ? onSnapshot(collection(db, 'aulasExtras'), (snapshot) => {
          setAulasExtras(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
        }, (error) => {
          console.error("Erro ao buscar aulas extras:", error);
        })
      : null;

    const unsubAvaliacoes = onSnapshot(filtroAvaliacoes, (snapshot) => {
      setAvaliacoesCadastradas(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (error) => {
      console.error("Erro ao buscar avaliações:", error);
    });

    return () => {
      unsubAgendamentos();
      unsubPresencas();
      unsubAvaliacoes();
      if (unsubCobrancas) unsubCobrancas();
      if (unsubAulasExtras) unsubAulasExtras();
    };
  }, [usuario?.uid, souAdmin, souIgreja, minhaIgreja?.poloId]);

  // Despesas e metas de faturamento — dados sensíveis do caixa do projeto, só fazem
  // sentido pro admin (nem aluno, nem igreja precisam ou devem ver isso). Por isso ficam
  // num efeito separado do de agendamentos/presenças/avaliações acima, e só buscam quando
  // a conta logada é mesmo a do admin — qualquer outra situação (visitante, aluno, igreja,
  // ou admin que acabou de deslogar) limpa as duas listas.
  useEffect(() => {
    if (!souAdmin) {
      setDespesasCadastradas([]);
      setMetasCadastradas([]);
      return;
    }
    const unsubDespesas = onSnapshot(collection(db, 'despesas'), (snapshot) => {
      setDespesasCadastradas(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (error) => {
      console.error("Erro ao buscar despesas:", error);
    });
    const unsubMetas = onSnapshot(collection(db, 'metas'), (snapshot) => {
      setMetasCadastradas(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (error) => {
      console.error("Erro ao buscar metas:", error);
    });
    return () => {
      unsubDespesas();
      unsubMetas();
    };
  }, [souAdmin]);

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

  // --- Despesas e metas de faturamento (aba Financeiro) ---
  const adicionarDespesa = async (e) => {
    e.preventDefault();
    const valorNumerico = Number(String(novaDespesa.valor).replace(',', '.'));
    if (!novaDespesa.data || !novaDespesa.descricao.trim() || !valorNumerico || valorNumerico <= 0) return;
    setSalvandoDespesa(true);
    try {
      await addDoc(collection(db, 'despesas'), {
        data: novaDespesa.data,
        descricao: novaDespesa.descricao.trim(),
        valor: valorNumerico,
        categoria: novaDespesa.categoria.trim() || 'Outras',
        poloId: novaDespesa.poloId || null,
        criadoEm: new Date().toISOString()
      });
      setNovaDespesa({ data: '', descricao: '', valor: '', categoria: '', poloId: '' });
    } catch (err) {
      console.error('Erro ao salvar despesa:', err);
      alert('Erro ao salvar a despesa. Tente novamente.');
    } finally {
      setSalvandoDespesa(false);
    }
  };

  const removerDespesa = async (id) => {
    if (!window.confirm('Remover essa despesa?')) return;
    try {
      await deleteDoc(doc(db, 'despesas', id));
    } catch (err) {
      console.error('Erro ao remover despesa:', err);
      alert('Erro ao remover a despesa.');
    }
  };

  const adicionarOuAtualizarMeta = async (e) => {
    e.preventDefault();
    const valorNumerico = Number(String(novaMeta.valorMeta).replace(',', '.'));
    if (!novaMeta.poloId || !novaMeta.mes || !valorNumerico || valorNumerico <= 0) return;
    setSalvandoMeta(true);
    try {
      // Uma meta só por polo+mês — usa um id previsível (em vez de deixar o Firestore
      // gerar um id aleatório) pra que cadastrar de novo a meta do mesmo polo/mês
      // ATUALIZE o valor, em vez de criar uma segunda meta duplicada pro mesmo período.
      const idMeta = `${novaMeta.poloId}_${novaMeta.mes}`;
      await setDoc(doc(db, 'metas', idMeta), {
        poloId: novaMeta.poloId,
        mes: novaMeta.mes,
        valorMeta: valorNumerico,
        atualizadoEm: new Date().toISOString()
      });
      setNovaMeta({ poloId: '', mes: '', valorMeta: '' });
    } catch (err) {
      console.error('Erro ao salvar meta:', err);
      alert('Erro ao salvar a meta. Tente novamente.');
    } finally {
      setSalvandoMeta(false);
    }
  };

  const removerMeta = async (id) => {
    if (!window.confirm('Remover essa meta?')) return;
    try {
      await deleteDoc(doc(db, 'metas', id));
    } catch (err) {
      console.error('Erro ao remover meta:', err);
      alert('Erro ao remover a meta.');
    }
  };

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

  // Dispara o e-mail automático do recibo (função serverless api/recibos/enviar) sem
  // travar a tela: se o e-mail falhar (ex: RESEND_API_KEY ainda não configurada na
  // Vercel), o pagamento continua marcado como pago normalmente — só fica faltando
  // reenviar depois. Pagamentos feitos por Pix dentro do site já disparam esse mesmo
  // e-mail sozinhos, direto do webhook do Mercado Pago; isso aqui cobre o caminho
  // manual (dinheiro, Pix combinado fora do site, etc.).
  const dispararReciboAutomatico = async (corpo) => {
    try {
      const idToken = await usuario.getIdToken();
      await fetch('/api/recibos/enviar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify(corpo)
      });
    } catch (err) {
      console.error('Erro ao disparar recibo automático:', err);
    }
  };

  // Número sequencial de controle do recibo (pra achar rápido numa conversa, planilha,
  // etc — tipo um talão de recibo de papel: 1, 2, 3...). Guardado direto no documento
  // do agendamento (aluno individual) ou da igreja (pacote), no campo "numeroRecibo",
  // e o "próximo número" fica só num contador central em "contadores/recibos" (campo
  // "ultimoNumero"). É IDEMPOTENTE: se o documento já tem um número (porque esse mesmo
  // pagamento já gerou recibo antes, seja na tela ou pelo e-mail automático), devolve
  // esse mesmo número de novo em vez de andar o contador — assim, gerar o recibo de
  // novo (reabrir, reenviar) NUNCA cria um número novo pro mesmo pagamento. Roda dentro
  // de uma transação do Firestore pra não correr o risco de dois pagamentos saírem com
  // o mesmo número se dois cliques (ou um clique + um Pix aprovado) acontecerem quase
  // juntos. A mesma lógica existe também no back-end (api/_recibos.js), pro caminho
  // 100% automático do Pix aprovado pelo webhook, que nunca passa por aqui.
  // "campo" é sempre "numeroRecibo", EXCETO nas parcelas de pacote dividido (Água
  // Limpa, 2x), onde cada parcela precisa do próprio número (senão a parcela 2
  // sobrescreveria o número da parcela 1 no mesmo documento da igreja) — nesse caso
  // usamos "parcela1NumeroRecibo", "parcela2NumeroRecibo", etc., mas todas continuam
  // puxando do MESMO contador central, então o número nunca se repete entre elas.
  const garantirNumeroRecibo = async (colecao, id, campo = 'numeroRecibo') => {
    if (!id) return null;
    const refDocumento = doc(db, colecao, id);
    const refContador = doc(db, 'contadores', 'recibos');
    return runTransaction(db, async (transacao) => {
      const snapDocumento = await transacao.get(refDocumento);
      const numeroExistente = snapDocumento.data()?.[campo];
      if (numeroExistente) return numeroExistente;
      const snapContador = await transacao.get(refContador);
      const proximoNumero = (Number(snapContador.data()?.ultimoNumero) || 0) + 1;
      transacao.set(refContador, { ultimoNumero: proximoNumero }, { merge: true });
      transacao.update(refDocumento, { [campo]: proximoNumero });
      return proximoNumero;
    });
  };

  const alternarPagamento = async (id, statusAtual) => {
    try {
      const novoStatus = !statusAtual;
      await updateDoc(doc(db, 'agendamentos', id), {
        pago: novoStatus
      });
      if (novoStatus) {
        try { await garantirNumeroRecibo('agendamentos', id); } catch (errNumero) {
          console.error('Erro ao gerar o número do recibo:', errNumero);
        }
        dispararReciboAutomatico({ agendamentoId: id });
      }
    } catch (err) {
      console.error("Erro ao atualizar pagamento:", err);
    }
  };

  const alterarTipoPagamento = async (id, novoTipo) => {
    try {
      await updateDoc(doc(db, 'agendamentos', id), { tipoPagamento: novoTipo });
    } catch (err) {
      console.error('Erro ao alterar tipo de pagamento:', err);
      alert('Erro ao alterar o tipo de pagamento.');
    }
  };

  const alterarFormaPagamento = async (id, novaForma) => {
    try {
      await updateDoc(doc(db, 'agendamentos', id), { formaPagamento: novaForma });
    } catch (err) {
      console.error('Erro ao alterar forma de pagamento:', err);
      alert('Erro ao alterar a forma de pagamento.');
    }
  };

  // Data de pagamento é sempre escolhida por você (nunca preenchida sozinha) — serve
  // tanto pra marcar quando um pagamento já caiu quanto pra guardar uma data combinada
  // que ainda vai acontecer.
  const alterarDataPagamento = async (id, novaData) => {
    try {
      await updateDoc(doc(db, 'agendamentos', id), { dataPagamento: novaData });
    } catch (err) {
      console.error('Erro ao alterar data de pagamento:', err);
      alert('Erro ao alterar a data de pagamento.');
    }
  };

  // Define de uma vez o tipo de pagamento (pacote/individual) de TODOS os alunos de um
  // polo — pra depois você só ajustar exceção por exceção (ex: 1 aluno individual no
  // meio de um polo que é pacote) direto no seletor de cada card.
  const definirTipoPagamentoPorPolo = async (poloId, tipo) => {
    const alvos = agendamentos.filter(a => a.local === poloId);
    if (alvos.length === 0) {
      alert('Não tem nenhum aluno cadastrado nesse polo ainda.');
      return;
    }
    const nomePolo = LOCALIZACOES.find(l => l.id === poloId)?.nome || poloId;
    if (!window.confirm(`Marcar os ${alvos.length} aluno(s) do polo "${nomePolo}" como "${tipo === 'individual' ? 'Individual' : 'Pacote'}"? Isso não mexe em quem já está marcado como pago ou pendente, só no tipo de cobrança.`)) return;
    try {
      for (const item of alvos) {
        await updateDoc(doc(db, 'agendamentos', item.id), { tipoPagamento: tipo });
      }
    } catch (err) {
      console.error('Erro ao definir tipo de pagamento em lote:', err);
      alert('Erro ao aplicar em lote — alguns alunos podem ter ficado sem atualizar.');
    }
  };

  // Abre o recibo já com um valor sugerido (editável) — chamado assim que o pagamento
  // combinado tem uma data definida, direto do card do aluno na aba Pagamentos. Se você já
  // combinou um valor específico (campo "Valor combinado" mais abaixo), usa ele em vez do
  // valor padrão do tipo, pra bater com o que realmente foi cobrado.
  const abrirRecibo = async (item) => {
    const polo = LOCALIZACOES.find(l => l.id === item.local);
    setQuantidadeAulasRecibo(1);
    const valorPadrao = item.valorCombinado != null && item.valorCombinado !== ''
      ? item.valorCombinado
      : valorSugeridoRecibo(item, polo, 1);
    setValorRecibo(String(valorPadrao));
    // Já garante o número de controle assim que o recibo é aberto (não só quando
    // marca como pago) — cobre o caso de gerar o recibo antes de marcar como pago
    // (o botão "Gerar Recibo" só exige uma data de pagamento definida, não o status
    // "pago" em si).
    let numeroRecibo = item.numeroRecibo || null;
    try { numeroRecibo = await garantirNumeroRecibo('agendamentos', item.id); } catch (err) {
      console.error('Erro ao gerar o número do recibo:', err);
    }
    setItemRecibo({ ...item, origem: 'aluno', numeroRecibo });
  };

  // Recibo de pagamento em pacote sai em nome da IGREJA mantenedora do polo, não do
  // aluno individual — já que a cobrança do pacote agora é consolidada por igreja
  // (aba Igrejas), em vez de cobrada aluno por aluno. Chamado direto do card da igreja.
  const abrirReciboIgreja = async (igreja) => {
    setQuantidadeAulasRecibo(1);
    const valorPadrao = igreja.valorCombinado != null && igreja.valorCombinado !== ''
      ? igreja.valorCombinado
      : (VALOR_PACOTE_POR_POLO[igreja.poloId] ?? VALOR_PACOTE_PADRAO_OUTROS);
    setValorRecibo(String(valorPadrao));
    let numeroRecibo = igreja.numeroRecibo || null;
    try { numeroRecibo = await garantirNumeroRecibo('igrejas', igreja.id); } catch (err) {
      console.error('Erro ao gerar o número do recibo:', err);
    }
    setItemRecibo({
      id: igreja.id,
      origem: 'igreja',
      nome: igreja.nome,
      local: igreja.poloId,
      tipoPagamento: 'pacote',
      formaPagamento: igreja.formaPagamento,
      dataPagamento: igreja.dataPagamento,
      valorCombinado: igreja.valorCombinado,
      numeroRecibo
    });
  };

  // Transforma o cartão do recibo (a mesma div que aparece na tela) numa imagem
  // (html2canvas) e encaixa essa imagem dentro de um PDF A4 (jsPDF) — assim o PDF
  // sai idêntico ao que já aparece na tela, sem ter que redesenhar o recibo numa
  // biblioteca de PDF diferente. Baixa direto no dispositivo de quem clicou (não
  // manda pra nenhum servidor) — é só isso que dá pra fazer sem envio por e-mail
  // (que precisa de um serviço de e-mail configurado, combinado de deixar pra depois).
  const baixarPdfRecibo = async () => {
    if (!reciboRef.current) return;
    setGerandoPdfRecibo(true);
    try {
      // Espera os dados do emissor (aba Configurações) já terem chegado do Firestore
      // ANTES de tirar a "foto" do recibo — sem isso, gerar o PDF rápido demais (bem
      // no momento em que a tela abre) tirava a foto com o bloco "Emitido por" ainda
      // vazio. Espera no máximo 3 segundos; se nesse tempo os dados não chegarem
      // (ex.: cadastro do emissor realmente vazio), segue sem esse bloco mesmo, em
      // vez de travar pra sempre.
      if (!proprietarioCarregadoRef.current) {
        await new Promise((resolve) => {
          const inicio = Date.now();
          const checar = () => {
            if (proprietarioCarregadoRef.current || Date.now() - inicio > 3000) { resolve(); return; }
            setTimeout(checar, 100);
          };
          checar();
        });
      }
      const cartao = reciboRef.current;
      // O cartão do recibo fica dentro de um fundo "position: fixed" (o modal que
      // escurece o resto da tela) — o html2canvas tem um bug conhecido com isso: ele
      // tira a "foto" só do que está dentro da altura da JANELA visível, cortando
      // tudo que passar disso (é exatamente o "corta embaixo", inclusive o bloco
      // "Emitido por" que fica bem no final). Forçando explicitamente o tamanho da
      // "janela" que ele usa por dentro pra ser do tamanho INTEIRO do cartão (em vez
      // do tamanho da tela do celular/notebook), ele deixa de cortar, porque nada
      // fica "fora da janela" nunca mais.
      const canvas = await html2canvas(cartao, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        x: 0,
        y: 0,
        scrollX: 0,
        scrollY: 0,
        width: cartao.scrollWidth,
        height: cartao.scrollHeight,
        windowWidth: cartao.scrollWidth,
        windowHeight: cartao.scrollHeight
      });
      const imagem = canvas.toDataURL('image/png');
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      // Encaixa a "foto" do recibo INTEIRA dentro de uma página só, com uma margem —
      // em vez de esticar pra largura total (o que fazia o final do recibo passar do
      // fim da página e ficar cortado quando o conteúdo era mais alto que uma A4).
      const margemMm = 8;
      const larguraDisponivel = pdf.internal.pageSize.getWidth() - margemMm * 2;
      const alturaDisponivel = pdf.internal.pageSize.getHeight() - margemMm * 2;
      const proporcao = canvas.width / canvas.height;
      let larguraFinal = larguraDisponivel;
      let alturaFinal = larguraFinal / proporcao;
      if (alturaFinal > alturaDisponivel) {
        alturaFinal = alturaDisponivel;
        larguraFinal = alturaFinal * proporcao;
      }
      const x = (pdf.internal.pageSize.getWidth() - larguraFinal) / 2;
      pdf.addImage(imagem, 'PNG', x, margemMm, larguraFinal, alturaFinal);
      const nomeArquivo = `recibo-${(itemRecibo?.nome || 'acordes-de-davi').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`;
      pdf.save(nomeArquivo);
    } catch (err) {
      console.error('Erro ao gerar o PDF do recibo:', err);
      alert('Não foi possível gerar o PDF agora. Tente de novo, ou use "Imprimir / Salvar PDF".');
    } finally {
      setGerandoPdfRecibo(false);
    }
  };

  // Mesma ideia do baixarPdfRecibo acima (html2canvas "fotografa" o que já está na tela e
  // encaixa num PDF), mas genérica pra qualquer relatório — e, diferente do recibo (que
  // sempre cabe numa página só), um relatório pode ser bem mais alto que uma folha A4, então
  // essa versão CORTA a "foto" em fatias e cria uma página nova pra cada fatia, em vez de
  // espremer tudo numa página só (o que deixaria a letra ilegível).
  const baixarPdfElemento = async (elementoRef, nomeArquivo) => {
    if (!elementoRef.current) return;
    setGerandoPdfRelatorio(true);
    try {
      const elemento = elementoRef.current;
      const canvas = await html2canvas(elemento, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        x: 0,
        y: 0,
        scrollX: 0,
        scrollY: 0,
        width: elemento.scrollWidth,
        height: elemento.scrollHeight,
        windowWidth: elemento.scrollWidth,
        windowHeight: elemento.scrollHeight
      });
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const margemMm = 10;
      const larguraDisponivelMm = pdf.internal.pageSize.getWidth() - margemMm * 2;
      const alturaPaginaMm = pdf.internal.pageSize.getHeight() - margemMm * 2;
      const mmPorPixel = larguraDisponivelMm / canvas.width;
      const alturaPaginaPx = Math.floor(alturaPaginaMm / mmPorPixel);

      let yPx = 0;
      let pagina = 0;
      while (yPx < canvas.height) {
        const alturaFatiaPx = Math.min(alturaPaginaPx, canvas.height - yPx);
        const canvasFatia = document.createElement('canvas');
        canvasFatia.width = canvas.width;
        canvasFatia.height = alturaFatiaPx;
        canvasFatia.getContext('2d').drawImage(canvas, 0, yPx, canvas.width, alturaFatiaPx, 0, 0, canvas.width, alturaFatiaPx);
        if (pagina > 0) pdf.addPage();
        pdf.addImage(canvasFatia.toDataURL('image/png'), 'PNG', margemMm, margemMm, larguraDisponivelMm, alturaFatiaPx * mmPorPixel);
        yPx += alturaFatiaPx;
        pagina += 1;
      }
      pdf.save(nomeArquivo);
    } catch (err) {
      console.error('Erro ao gerar o PDF do relatório:', err);
      alert('Não foi possível gerar o PDF agora. Tente de novo.');
    } finally {
      setGerandoPdfRelatorio(false);
    }
  };

  // Gera um arquivo .csv (abre certinho no Excel/Planilhas Google, com acentuação) a partir
  // de uma lista de colunas e linhas — usa ";" como separador (padrão do Excel em
  // português, onde "," já é o separador decimal) e um BOM no início pro Excel reconhecer o
  // arquivo como UTF-8 e não embaralhar os acentos.
  const baixarCsv = (nomeArquivo, colunas, linhas) => {
    const escapar = (valor) => {
      const texto = String(valor ?? '');
      return /[",;\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
    };
    const conteudo = '\uFEFF' + [colunas, ...linhas].map((linha) => linha.map(escapar).join(';')).join('\n');
    const blob = new Blob([conteudo], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = nomeArquivo;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Aluno e igreja pedindo o recibo NO PRÓPRIO portal: baixa o PDF sozinho, sem
  // precisar clicar em "Baixar PDF" — é o "gerar imediatamente" que foi pedido pra
  // esses dois papéis (o admin continua podendo editar quantidade/valor antes, e só
  // baixa clicando). Espera os dados do emissor (aba Configurações) já terem
  // chegado do Firestore ANTES de tirar a "foto" — sem isso, a primeira vez que a
  // pessoa abre o portal (antes desses dados carregarem) o PDF saía sem o bloco
  // "Emitido por", e só aparecia certo depois de atualizar a página (quando esses
  // dados já estavam em cache local).
  useEffect(() => {
    if (!itemRecibo || souAdmin || !proprietarioCarregado) return;
    const tempo = setTimeout(() => { baixarPdfRecibo(); }, 400);
    return () => clearTimeout(tempo);
  }, [itemRecibo, souAdmin, proprietarioCarregado]);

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

  // Valor combinado é o que vira a cobrança via Pix online (botão "Pagar com Pix" no
  // Portal do Aluno) — fica separado do valor do recibo pra você poder ajustar/confirmar
  // antes de liberar a cobrança pro aluno pagar sozinho.
  // Aulas fora da grade do polo (data extra). Ficam na coleção "aulasExtras" e entram no
  // calendário da Pauta. Presença marcada numa data extra conta para a cobrança por chamada.
  const adicionarAulaExtra = async (localId, instrumento, dataIso) => {
    if (!dataIso) return;
    const id = `${localId}_${instrumento}_${dataIso}`.replace(/[^A-Za-z0-9_-]/g, '_');
    try {
      await setDoc(doc(db, 'aulasExtras', id), {
        local: localId,
        instrumento,
        data: dataIso,
        criadoEm: new Date().toISOString()
      });
    } catch (err) {
      console.error('Erro ao adicionar aula extra:', err);
      alert('Erro ao adicionar a data. Tente novamente.');
    }
  };

  const removerAulaExtra = async (id) => {
    if (!window.confirm('Remover esta data extra do calendário? As presenças já marcadas nela continuam salvas.')) return;
    try {
      await deleteDoc(doc(db, 'aulasExtras', id));
    } catch (err) {
      console.error('Erro ao remover aula extra:', err);
      alert('Erro ao remover a data. Tente novamente.');
    }
  };

  const alterarValorCombinado = async (id, novoValor) => {
    try {
      const valor = novoValor === '' ? null : Number(novoValor);
      await updateDoc(doc(db, 'agendamentos', id), { valorCombinado: valor });
    } catch (err) {
      console.error('Erro ao alterar valor combinado:', err);
      alert('Erro ao salvar o valor combinado.');
    }
  };

  // Chama a função serverless /api/mercadopago/criar-pix (Vercel) que gera a cobrança
  // Pix de verdade no Mercado Pago. Só funciona depois que o admin definir o "Valor
  // combinado" desse agendamento e depois que as variáveis de ambiente do Mercado Pago
  // e do Firebase Admin estiverem configuradas na Vercel (ver PAGAMENTO_PIX_SETUP.md).
  const pagarComPix = async (item) => {
    setErroPix('');
    setDadosPix(null);
    setGerandoPix(true);
    try {
      const idToken = await usuario.getIdToken();
      const resposta = await fetch('/api/mercadopago/criar-pix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ agendamentoId: item.id, email: usuario.email })
      });
      const dados = await resposta.json();
      if (!resposta.ok) {
        throw new Error(dados?.erro || 'Não foi possível gerar o Pix agora.');
      }
      setDadosPix(dados);
      setPixEmAndamento(item.id);
    } catch (err) {
      console.error('Erro ao gerar Pix:', err);
      setErroPix(err.message || 'Não foi possível gerar o Pix agora. Tente novamente em instantes.');
    } finally {
      setGerandoPix(false);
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

  // Parser de CSV que respeita campos entre aspas (necessário porque o cabeçalho
  // do formulário tem vírgula dentro de um campo, ex: "Possuí violão, bateria...?")
  const parseLinhaCSV = (linha) => {
    const resultado = [];
    let atual = '';
    let dentroAspas = false;
    for (let i = 0; i < linha.length; i++) {
      const c = linha[i];
      if (c === '"') {
        if (dentroAspas && linha[i + 1] === '"') {
          atual += '"';
          i++;
        } else {
          dentroAspas = !dentroAspas;
        }
      } else if (c === ',' && !dentroAspas) {
        resultado.push(atual);
        atual = '';
      } else {
        atual += c;
      }
    }
    resultado.push(atual);
    return resultado;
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

  // Alunos com horário fixo na grade nova (campos dia/horarioLabel) mostram o dia + horário;
  // alunos do cadastro livre antigo (campos data/horario) mostram no formato antigo;
  // só cai em "A combinar" quando não existe nenhum dos dois.
  const formatarHorario = (item) => {
    if (item.dia && item.horarioLabel) return `${item.dia} · ${item.horarioLabel}`;
    if (item.data) return `${item.data} às ${item.horario}`;
    return 'A combinar';
  };

  const formatarMinutos = (totalMin) => {
    const h = Math.floor(totalMin / 60).toString().padStart(2, '0');
    const m = (totalMin % 60).toString().padStart(2, '0');
    return `${h}:${m}`;
  };

  // Gera os blocos de horário de um dia a partir de início/fim/duração — ex:
  // 08:00 até 13:20 de 40 em 40 min vira ["08:00-08:40", "08:40-09:20", ...]
  const gerarHorarios = (inicio, fim, duracaoMin) => {
    const [hIni, mIni] = inicio.split(':').map(Number);
    const [hFim, mFim] = fim.split(':').map(Number);
    let atual = hIni * 60 + mIni;
    const fimTotal = hFim * 60 + mFim;
    const horarios = [];
    while (atual + duracaoMin <= fimTotal) {
      const valorInicio = formatarMinutos(atual);
      const fimBloco = atual + duracaoMin;
      horarios.push({ value: valorInicio, label: `${valorInicio} - ${formatarMinutos(fimBloco)}` });
      atual = fimBloco;
    }
    return horarios;
  };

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

  // Lista final de polos: começa dos polos padrão (fixos no código, sempre existem,
  // nunca somem por falta de dado no Firestore) e aplica por cima o que estiver salvo
  // na coleção "polos" — uma edição de nome/descrição de um polo padrão, uma marca de
  // "removido" nele, ou um polo novo criado pelo admin (id que não é dos padrão).
  // Assim, se a coleção "polos" estiver vazia (app recém-publicado, ninguém clicou em
  // nada ainda), os três polos de sempre continuam aparecendo — nada desaparece.
  const idsPadrao = new Set(POLOS_PADRAO.map(def => def.id));
  const LOCALIZACOES = [
    ...POLOS_PADRAO
      .map(def => {
        const salvo = polosCadastrados.find(p => p.id === def.id);
        if (salvo?.removido) return null;
        return salvo
          ? { id: def.id, nome: salvo.nome ?? def.nome, descricao: salvo.descricao ?? def.descricao, dataInicioAulas: salvo.dataInicioAulas ?? def.dataInicioAulas ?? '', integrantesBanda: salvo.integrantesBanda ?? def.integrantesBanda ?? [] }
          : { ...def, dataInicioAulas: def.dataInicioAulas ?? '', integrantesBanda: def.integrantesBanda ?? [] };
      })
      .filter(Boolean),
    ...polosCadastrados
      .filter(p => !idsPadrao.has(p.id) && !p.removido)
      .map(p => ({ id: p.id, nome: p.nome, descricao: p.descricao, dataInicioAulas: p.dataInicioAulas ?? '', integrantesBanda: p.integrantesBanda ?? [] }))
  ];

  // Lista final de tipos de instrumento: igual à lógica de LOCALIZACOES acima — começa
  // dos tipos padrão (fixos no código) e aplica por cima o que estiver salvo na coleção
  // "instrumentos" (edição de nome de um tipo padrão, marca de "removido", ou um tipo
  // novo criado pelo admin). Esse INSTRUMENTOS aqui (local, dentro do componente) é o
  // que vale em toda a tela a partir daqui — o INSTRUMENTOS_PADRAO (fixo, fora do
  // componente) é só a base de partida.
  const idsInstrumentosPadrao = new Set(INSTRUMENTOS_PADRAO.map(def => def.id));
  const INSTRUMENTOS = [
    ...INSTRUMENTOS_PADRAO
      .map(def => {
        const salvo = instrumentosCadastrados.find(i => i.id === def.id);
        if (salvo?.removido) return null;
        return salvo ? { ...def, nome: salvo.nome ? `Turma de ${salvo.nome}` : def.nome } : def;
      })
      .filter(Boolean),
    ...instrumentosCadastrados
      .filter(i => !idsInstrumentosPadrao.has(i.id) && !i.removido)
      .map(i => ({ id: i.id, nome: `Turma de ${i.nome}`, Icone: Music }))
  ];

  // Preenche automaticamente o "Valor combinado" de quem ainda não tem um definido — usa
  // a mesma sugestão de preço do botão "usar sugestão" (tabela de preços por polo, em
  // valorSugeridoRecibo) — assim o botão "Pagar com Pix" já aparece pro aluno no Portal
  // dele sem precisar o admin clicar em "usar sugestão" pra cada um, um por um. Só roda
  // enquanto o ADMIN está logado (só esse e-mail tem permissão pra editar "agendamentos"
  // pelas regras do Firestore) e nunca toca em quem já tem valor definido — o admin
  // continua podendo ajustar/corrigir o valor de qualquer aluno na aba Pagamentos, na mão,
  // a qualquer momento (isso nunca é sobrescrito de volta por aqui). A ref evita mandar a
  // mesma gravação duas vezes enquanto o Firestore ainda não confirmou a primeira.
  const valorAutoPreenchidoRef = useRef(new Set());
  useEffect(() => {
    if (!souAdmin) return;
    agendamentos
      .filter(item => !item.pago && (item.valorCombinado == null || item.valorCombinado === '') && !valorAutoPreenchidoRef.current.has(item.id))
      .forEach(item => {
        const polo = LOCALIZACOES.find(l => l.id === item.local);
        const sugestao = valorSugeridoRecibo(item, polo);
        if (sugestao > 0) {
          valorAutoPreenchidoRef.current.add(item.id);
          alterarValorCombinado(item.id, String(sugestao));
        }
      });
  }, [souAdmin, agendamentos]);

  // Dia da semana mostrado pro aluno (Portal do Aluno). Se o agendamento já tem "dia"
  // salvo, usa ele direto — é o caminho normal, salvo na hora do cadastro. Se não tiver
  // (cadastro antigo, importação de planilha sem essa coluna, etc.), busca esse mesmo
  // horário na aba "Horários" (turmasCadastradas) e usa o dia configurado lá pra esse
  // local + instrumento + horário — assim o aluno sempre vê o dia certo, de acordo com a
  // grade atual, mesmo que o registro dele esteja incompleto.
  const diaDoAgendamento = (item) => {
    if (item?.dia) return item.dia;
    const turma = turmasCadastradas.find(t =>
      t.local === item?.local &&
      t.instrumento === item?.instrumento &&
      (t.horarios || []).some(h => h.value === item?.horario || h.label === item?.horarioLabel)
    );
    return turma?.dia || '';
  };

  // Data (calendário real, não só o dia da semana) da próxima aula desse agendamento —
  // mostrado no Portal do Aluno. Reaproveita o mesmo cálculo já usado na aba Pauta
  // (gerarDatasDaTurma, a partir do dia da semana + "Data de início das aulas" do polo,
  // configurada na aba Horários). Sem essa data de início configurada no polo, ou sem
  // reconhecer o dia da semana, não tem como calcular — devolve null nesses casos, sem
  // travar a tela.
  const proximaDataAula = (item) => {
    const polo = LOCALIZACOES.find(l => l.id === item?.local);
    if (!polo?.dataInicioAulas) return null;
    const dia = diaDoAgendamento(item);
    if (!dia) return null;
    const datas = gerarDatasDaTurma({ dia }, polo.dataInicioAulas);
    if (datas.length === 0) return null;
    const hojeIso = paraISO(new Date());
    return datas.find(d => d >= hojeIso) || datas[datas.length - 1] || null;
  };

  // Próxima data de pagamento de uma igreja/polo — mostrado no Portal da Igreja.
  // Mesma lógica automática já usada no Relatório Financeiro (calcularVencimentoPeriodico,
  // a cada 14 dias, ou por parcela quando o polo tem mais de uma — ver PARCELAS_POR_POLO):
  // se a conta (ou a parcela) já está paga, mostra o vencimento do ciclo SEGUINTE, em vez
  // de sumir sem nenhuma data; se não está paga, mostra o próprio vencimento pendente ou
  // atrasado. Quando tem mais de uma parcela, mostra a que vence primeiro entre elas —
  // essa é "a próxima" pra igreja de verdade. Sem "Data de início das aulas" configurada
  // pra esse polo (aba Horários), não tem como calcular — devolve null.
  const proximoVencimentoIgreja = (igreja) => {
    const polo = LOCALIZACOES.find(l => l.id === igreja?.poloId);
    if (!polo?.dataInicioAulas) return null;
    const numParcelas = numParcelasDoPolo(igreja.poloId);
    if (numParcelas <= 1) {
      const calculo = calcularVencimentoPeriodico(polo.dataInicioAulas, cicloVencimentoDiasDoPolo(igreja.poloId), 0, !!igreja.pago);
      return calculo?.vencimento || null;
    }
    let maisProxima = null;
    for (let n = 1; n <= numParcelas; n++) {
      // Conta como pago tanto se essa parcela específica foi marcada quanto se o
      // pagamento foi registrado de uma vez só, pelo valor total (o campo "pago" único
      // da igreja, usado no botão de Pix consolidado) — senão quem paga tudo de uma vez
      // pelo Pix nunca vê a data avançar pra próxima, mesmo já tendo pago aquele ciclo.
      const paga = !!igreja[`parcela${n}Pago`] || !!igreja.pago;
      const calculo = calcularVencimentoPeriodico(polo.dataInicioAulas, 28, (n - 1) * 14, paga);
      if (calculo?.vencimento && (!maisProxima || calculo.vencimento < maisProxima)) {
        maisProxima = calculo.vencimento;
      }
    }
    return maisProxima;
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

  // --- Exportar contatos dos alunos por polo, pra importar no telefone e adicionar em
  // massa nos grupos/listas de transmissão do WhatsApp -----------------------------------
  // O WhatsApp não tem um jeito de "colar uma lista de números" direto — ele sempre lê os
  // contatos já salvos no telefone. Por isso a exportação aqui não é uma lista simples: é
  // um arquivo .vcf (cartão de contato/vCard), o formato padrão que o app de Contatos do
  // celular (Android ou iPhone) sabe importar de uma vez só. Depois de importado, os
  // alunos aparecem como contatos normais e já dá pra selecionar todo mundo de um polo de
  // uma vez pra criar um grupo ou lista de transmissão no WhatsApp.

  // Tenta reconhecer um número de celular brasileiro (DDD + número, com ou sem "55" na
  // frente, com ou sem parênteses/traço/espaço no meio) e devolve só dígitos, sempre com
  // "55" na frente — é o formato que o WhatsApp/Contatos espera pra reconhecer o número.
  // Se o texto não bater com nenhum padrão conhecido, devolve só os dígitos como vieram
  // (sem inventar DDD nem descartar o contato só por causa de um formato diferente).
  const normalizarTelefoneContato = (bruto) => {
    const digitos = (bruto || '').replace(/\D/g, '');
    if (!digitos) return null;
    if (digitos.startsWith('55') && (digitos.length === 12 || digitos.length === 13)) return digitos;
    if (digitos.length === 10 || digitos.length === 11) return `55${digitos}`;
    return digitos;
  };

  // Agrupa por polo os alunos com telefone cadastrado, um contato por nome+telefone
  // (mesma lógica de "mesmo aluno com 2 aulas" usada em gruposDuplicados, pra não gerar
  // um cartão de contato repetido pra quem faz mais de um instrumento no mesmo polo).
  const contatosUnicosPorPolo = useMemo(() => {
    const mapa = new Map();
    agendamentos.forEach(item => {
      const telefone = normalizarTelefoneContato(item.telefone);
      if (!telefone || !item.nome) return;
      const poloId = item.local;
      if (!mapa.has(poloId)) mapa.set(poloId, new Map());
      const chave = `${normalizarTexto(item.nome)}|${telefone}`;
      if (!mapa.get(poloId).has(chave)) {
        mapa.get(poloId).set(chave, { nome: item.nome.trim(), telefone });
      }
    });
    return mapa;
  }, [agendamentos]);

  const gerarConteudoVcf = (contatos) => contatos.map(c => (
    `BEGIN:VCARD\nVERSION:3.0\nFN:${c.nome}\nTEL;TYPE=CELL:+${c.telefone}\nEND:VCARD`
  )).join('\n');

  const baixarArquivoTexto = (conteudo, nomeArquivo, tipo) => {
    const blob = new Blob([conteudo], { type: tipo });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nomeArquivo;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportarContatosPolo = (poloId) => {
    const contatos = Array.from(contatosUnicosPorPolo.get(poloId)?.values() || []);
    if (contatos.length === 0) return;
    const nomePolo = LOCALIZACOES.find(l => l.id === poloId)?.nome || poloId;
    baixarArquivoTexto(gerarConteudoVcf(contatos), `contatos-${normalizarTexto(nomePolo)}.vcf`, 'text/vcard');
  };

  const exportarContatosTodosPolos = () => {
    const todos = [];
    contatosUnicosPorPolo.forEach((mapaContatos, poloId) => {
      const nomePolo = LOCALIZACOES.find(l => l.id === poloId)?.nome || poloId;
      mapaContatos.forEach(c => todos.push({ ...c, nome: `${c.nome} (${nomePolo})` }));
    });
    if (todos.length === 0) return;
    baixarArquivoTexto(gerarConteudoVcf(todos), 'contatos-todos-os-polos.vcf', 'text/vcard');
  };

  const formatarTelefoneExibicao = (digitos) => {
    if (!digitos) return '';
    let resto = digitos;
    let prefixo = '';
    if (digitos.startsWith('55') && (digitos.length === 12 || digitos.length === 13)) {
      prefixo = '+55 ';
      resto = digitos.slice(2);
    }
    if (resto.length === 10 || resto.length === 11) {
      const ddd = resto.slice(0, 2);
      const numero = resto.slice(2);
      const meio = numero.length === 9 ? numero.slice(0, 5) : numero.slice(0, 4);
      const fim = numero.length === 9 ? numero.slice(5) : numero.slice(4);
      return `${prefixo}(${ddd}) ${meio}-${fim}`;
    }
    return prefixo + resto;
  };

  const gerarPdfListaContatos = (tituloArquivo, grupos) => {
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const margemMm = 18;
    const larguraPagina = pdf.internal.pageSize.getWidth();
    const alturaPagina = pdf.internal.pageSize.getHeight();
    let y = margemMm;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(16);
    pdf.text('Projeto Acordes de Davi', margemMm, y);
    y += 7;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(11);
    pdf.setTextColor(90, 90, 90);
    pdf.text(`Lista de contatos — gerado em ${new Date().toLocaleDateString('pt-BR')}`, margemMm, y);
    y += 10;
    pdf.setTextColor(20, 20, 20);
    grupos.forEach((grupo) => {
      if (y > alturaPagina - margemMm - 16) { pdf.addPage(); y = margemMm; }
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(13);
      pdf.text(`${grupo.polo} (${grupo.contatos.length})`, margemMm, y);
      y += 3;
      pdf.setDrawColor(200, 200, 200);
      pdf.line(margemMm, y, larguraPagina - margemMm, y);
      y += 6;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(11);
      grupo.contatos.forEach((contato) => {
        if (y > alturaPagina - margemMm) { pdf.addPage(); y = margemMm; }
        pdf.text(contato.nome, margemMm, y);
        pdf.text(formatarTelefoneExibicao(contato.telefone), larguraPagina - margemMm, y, { align: 'right' });
        y += 7;
      });
      y += 6;
    });
    pdf.save(`contatos-${normalizarTexto(tituloArquivo)}.pdf`);
  };

  const exportarContatosPdfPolo = (poloId) => {
    const contatos = Array.from(contatosUnicosPorPolo.get(poloId)?.values() || [])
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    if (contatos.length === 0) return;
    const nomePolo = LOCALIZACOES.find(l => l.id === poloId)?.nome || poloId;
    gerarPdfListaContatos(nomePolo, [{ polo: nomePolo, contatos }]);
  };

  const exportarContatosPdfTodosPolos = () => {
    const grupos = [];
    contatosUnicosPorPolo.forEach((mapaContatos, poloId) => {
      const nomePolo = LOCALIZACOES.find(l => l.id === poloId)?.nome || poloId;
      const contatos = Array.from(mapaContatos.values()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      if (contatos.length > 0) grupos.push({ polo: nomePolo, contatos });
    });
    if (grupos.length === 0) return;
    grupos.sort((a, b) => a.polo.localeCompare(b.polo, 'pt-BR'));
    gerarPdfListaContatos('Todos os Polos', grupos);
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

  const descreverAula = (item) =>
    `${LOCALIZACOES.find(l => l.id === item.local)?.nome || item.local || 'Sem polo'} · ${item.instrumento || '—'} · ${formatarHorario({ ...item, dia: diaDoAgendamento(item) })}`;

  const formatarDataCurta = (iso) => {
    if (!iso) return 'nunca entrou';
    const d = new Date(iso);
    return isNaN(d) ? '—' : d.toLocaleDateString('pt-BR');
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

  // Cobranças por chamada (Mata Fria, São Luís, Tabernáculo, Água Limpa) — derivadas das
  // presenças marcadas. Ver REGRAS_COBRANCA.
  // Aba Pagamentos: só aparece quem já teve alguma aula marcada na chamada (presença ou falta).
  const agendamentosComChamada = useMemo(() => {
    const comChamada = new Set(presencasCadastradas.map((p) => p.agendamentoId));
    return agendamentos.filter((a) => comChamada.has(a.id));
  }, [agendamentos, presencasCadastradas]);

  const cobrancasPorChamada = useMemo(() => calcularCobrancasPorChamada({
    agendamentos,
    presencas: presencasCadastradas,
    pagas: cobrancasPagas,
    igrejas: igrejasCadastradas,
    nomePolo: (localId) => LOCALIZACOES.find(l => l.id === localId)?.nome || localId
  }), [agendamentos, presencasCadastradas, cobrancasPagas, igrejasCadastradas]);

  const alternarCobrancaPaga = async (cobranca) => {
    const valorTexto = `R$ ${cobranca.valor.toFixed(2)}`;
    const pergunta = cobranca.pago
      ? `Desfazer o pagamento de ${valorTexto} de ${cobranca.nome} (${cobranca.periodo})? A cobrança volta para "A pagar".`
      : `Confirmar o pagamento de ${valorTexto} de ${cobranca.nome} (${cobranca.periodo})?`;
    if (!window.confirm(pergunta)) return;
    try {
      await setDoc(doc(db, 'cobrancas', cobranca.id), {
        pago: !cobranca.pago,
        tipo: cobranca.tipo,
        nome: cobranca.nome,
        local: cobranca.local,
        localId: cobranca.localId || null,
        agendamentoId: cobranca.agendamentoId || null,
        poloId: cobranca.poloId || null,
        valor: cobranca.valor,
        periodo: cobranca.periodo,
        vencimento: cobranca.vencimento || null,
        dataPagamento: !cobranca.pago ? paraISO(new Date()) : null,
        formaPagamento: !cobranca.pago ? 'manual' : null,
        atualizadoEm: new Date().toISOString()
      }, { merge: true });
    } catch (err) {
      console.error('Erro ao marcar cobrança:', err);
      alert('Erro ao salvar a cobrança. Tente novamente.');
    }
  };

  const gerarPixCobranca = async (cobranca) => {
    setGerandoPixCobranca(cobranca.id);
    setPixCobranca(null);
    try {
      const idToken = await usuario.getIdToken();
      const resposta = await fetch('/api/mercadopago/criar-pix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({
          cobrancaId: cobranca.id,
          valorCobranca: cobranca.valor,
          nomeCobranca: cobranca.nome,
          descricaoCobranca: `${cobranca.nome} · ${cobranca.periodo}`,
          email: usuario.email
        })
      });
      const dados = await resposta.json();
      if (!resposta.ok) throw new Error(dados?.erro || 'Não foi possível gerar o Pix agora.');
      setPixCobranca({ id: cobranca.id, qrCode: dados.qrCode || '', qrCodeBase64: dados.qrCodeBase64 || '', valor: cobranca.valor });
    } catch (err) {
      console.error('Erro ao gerar Pix da cobrança:', err);
      alert(err.message || 'Não foi possível gerar o Pix agora. Tente novamente.');
    } finally {
      setGerandoPixCobranca(null);
    }
  };

  // Relatório financeiro (aba "Financeiro") — cruza cada conta (aluno individual ou
  // igreja/pacote) com o vencimento calculado automaticamente (ver comentário grande
  // acima de calcularVencimentoPeriodico) e separa em Pago / Pendente / Atrasado / Sem
  // dados suficientes pra calcular (polo sem "Data de início das aulas" definida, turma
  // com "dia" que o sistema não conseguiu interpretar, ou pacote sem conta de igreja
  // vinculada ainda na aba Igrejas).
  // Tabela "Individual / Pacote" da aba Financeiro: só os polos SEM regra de cobrança por
  // chamada. Nos polos com regra (REGRAS_COBRANCA), as cobranças vêm da chamada e aparecem
  // na seção "Cobranças por chamada" — sem data de início das aulas no cálculo.
  const relatorioFinanceiro = useMemo(() => {
    const linhas = [];
    const semRegra = (localId) => !REGRAS_COBRANCA[localId];

    agendamentos
      .filter(item => (item.tipoPagamento || 'pacote') === 'individual' && semRegra(item.local))
      .forEach(item => {
        const polo = LOCALIZACOES.find(l => l.id === item.local);
        linhas.push({
          tipo: 'individual',
          nome: item.nome,
          local: polo?.nome || item.local,
          valor: Number(item.valorCombinado) || 0,
          vencimento: null,
          status: item.pago ? 'pago' : 'semDados',
          motivo: 'Esse polo não tem regra de cobrança por chamada. Defina o valor combinado e marque o pagamento na aba Pagamentos.',
          numeroRecibo: item.numeroRecibo || null,
          origem: 'individual',
          itemOriginal: item
        });
      });

    const polosComPacote = new Set(
      agendamentos
        .filter(item => (item.tipoPagamento || 'pacote') !== 'individual' && semRegra(item.local))
        .map(item => item.local)
    );

    polosComPacote.forEach((localId) => {
      const polo = LOCALIZACOES.find(l => l.id === localId);
      const igreja = igrejasCadastradas.find(i => i.poloId === localId);
      if (!igreja) {
        linhas.push({
          tipo: 'pacote',
          nome: polo?.nome || localId,
          local: polo?.nome || localId,
          valor: 0,
          vencimento: null,
          status: 'semDados',
          motivo: 'Falta criar o acesso dessa igreja na aba Igrejas (é lá que fica o valor combinado e o status de pago).',
          numeroRecibo: null,
          origem: 'igreja',
          itemOriginal: null
        });
        return;
      }
      linhas.push({
        tipo: 'pacote',
        nome: igreja.nome || polo?.nome || localId,
        local: polo?.nome || localId,
        valor: Number(igreja.valorCombinado) || 0,
        vencimento: null,
        status: igreja.pago ? 'pago' : 'semDados',
        motivo: 'Esse polo não tem regra de cobrança por chamada. Defina o valor combinado e marque o pagamento na aba Igrejas.',
        numeroRecibo: igreja.numeroRecibo || null,
        origem: 'igreja',
        itemOriginal: igreja
      });
    });

    const porStatus = { pago: [], semDados: [] };
    linhas.forEach((linha) => porStatus[linha.status].push(linha));
    const somaValor = (lista) => lista.reduce((soma, l) => soma + l.valor, 0);

    return {
      pago: { itens: porStatus.pago, total: somaValor(porStatus.pago) },
      pendente: { itens: [], total: 0 },
      atrasado: { itens: [], total: 0 },
      semDados: { itens: porStatus.semDados, total: somaValor(porStatus.semDados) }
    };
  }, [agendamentos, igrejasCadastradas, polosCadastrados]);

  // Cobranças por chamada em formato de linha (para os Relatórios), com o status já
  // resolvido: pago, atrasado (vencida e não paga) ou pendente.
  const linhasCobrancasChamada = useMemo(() => {
    const hojeIso = paraISO(new Date());
    return cobrancasPorChamada.map((c) => ({
      tipo: c.tipo,
      nome: c.nome,
      local: c.local,
      valor: c.valor,
      vencimento: c.vencimento,
      status: c.pago ? 'pago' : ((c.vencimento || '') < hojeIso ? 'atrasado' : 'pendente'),
      motivo: '',
      numeroRecibo: null,
      origem: 'chamada',
      itemOriginal: agendamentos.find((a) => a.id === c.agendamentoId) || null,
      periodo: c.periodo
    }));
  }, [cobrancasPorChamada, agendamentos]);

  // --- Relatórios (aba Relatórios): reaproveita o que já existe (relatorioFinanceiro,
  // presenças, agendamentos) em formatos prontos pra tabela + exportação. ---

  // "Pagamentos": a mesma lista de contas (em dia/pendente/atrasado/sem dados) que já existe
  // na aba Financeiro, só numa lista única (uma linha por conta) com o status junto.
  const relatorioPagamentosFlat = useMemo(() => {
    const rotuloStatus = { pago: 'Em dia', pendente: 'Pendente', atrasado: 'Atrasado', semDados: 'Sem dados' };
    let linhas = [
      ...relatorioFinanceiro.atrasado.itens.map((l) => ({ ...l, statusRotulo: rotuloStatus.atrasado })),
      ...relatorioFinanceiro.pendente.itens.map((l) => ({ ...l, statusRotulo: rotuloStatus.pendente })),
      ...relatorioFinanceiro.pago.itens.map((l) => ({ ...l, statusRotulo: rotuloStatus.pago })),
      ...relatorioFinanceiro.semDados.itens.map((l) => ({ ...l, statusRotulo: rotuloStatus.semDados })),
      ...linhasCobrancasChamada.map((l) => ({ ...l, statusRotulo: rotuloStatus[l.status] })),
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
  }, [relatorioFinanceiro, linhasCobrancasChamada, relatorioPoloFiltro, relatorioInstrumentoFiltro]);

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

  // --- Aulas por aluno (aba Relatórios): cada aula do aluno com presença, avaliações e
  // cobrança. Usa os mesmos dados das outras telas (presenças da Pauta, avaliações do
  // cadastro e cobranças por chamada), então acompanha a chamada, as avaliações e os
  // pagamentos sem nada a mais pra sincronizar.
  const dataBrAula = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
  const rotuloSituacaoAula = { presente: 'Presente', falta: 'Falta', semChamada: 'Sem chamada', prevista: 'Prevista' };
  const estiloSituacaoAula = { presente: 'bg-green-100 text-green-700', falta: 'bg-red-100 text-red-700', semChamada: 'bg-amber-100 text-amber-800', prevista: 'bg-slate-100 text-slate-500' };

  const montarRelatorioAluno = (item) => {
    const polo = LOCALIZACOES.find((l) => l.id === item.local);
    const hojeIso = paraISO(new Date());
    const dentro = (d) => !!d && (relatorioAulasTodoPeriodo || !relatorioMesFiltro || d.startsWith(relatorioMesFiltro));
    const dia = diaDoAgendamento(item);
    const datasCalendario = polo?.dataInicioAulas && dia
      ? gerarDatasDaTurma({ dia }, polo.dataInicioAulas).filter((d) => d <= hojeIso)
      : [];
    const extrasDoInstrumento = aulasExtras.filter((e) => e.local === item.local && e.instrumento === item.instrumento);
    const extrasDatas = new Set(extrasDoInstrumento.map((e) => e.data));
    const presencasDoAluno = presencasCadastradas.filter((p) => p.agendamentoId === item.id);
    const avaliacoesDoAluno = avaliacoesCadastradas.filter((a) => a.agendamentoId === item.id);
    const datas = [...new Set([
      ...datasCalendario,
      ...[...extrasDatas].filter((d) => d <= hojeIso),
      ...presencasDoAluno.map((p) => p.data),
      ...avaliacoesDoAluno.map((a) => a.data),
    ])].filter((d) => dentro(d)).sort();
    const horario = item.horarioLabel || (typeof item.horario === 'object' ? item.horario?.label : item.horario) || '';

    // Qual cobrança cobre cada aula: mesma regra de agrupamento de calcularCobrancasPorChamada
    // (só conta presença marcada como presente).
    const datasComPresenca = (lista) => [...new Set(lista.filter((p) => p.presente === true && p.data).map((p) => p.data))].sort();
    const regraPolo = REGRAS_COBRANCA[item.local];
    const idCobrancaDaData = new Map();
    if (regraPolo?.modelo === 'individual_aulas') {
      const n = regraPolo.aulasPorCobranca;
      datasComPresenca(presencasDoAluno).forEach((d, i) => idCobrancaDaData.set(d, `ind_${item.id}_${Math.floor(i / n) + 1}`));
    } else if (regraPolo?.modelo === 'ciclo_registro') {
      // Ciclo por aulas registradas (presença ou falta), na ordem das datas: mesma regra de
      // calcularCiclos em cobrancaCiclos.mjs.
      const n = regraPolo.aulasPorCiclo;
      [...new Set(presencasDoAluno.filter((p) => p.data).map((p) => p.data))].sort()
        .forEach((d, i) => idCobrancaDaData.set(d, `ci_${item.id}_${Math.floor(i / n) + 1}`));
    } else if (regraPolo?.modelo === 'individual_quinzena') {
      blocosDeQuinzena(datasComPresenca(presencasDoAluno)).forEach((b) => b.datas.forEach((d) => idCobrancaDaData.set(d, `qz_${item.id}_${b.indice}`)));
    } else if (regraPolo?.modelo === 'pacote_quinzena') {
      const presencasDoPolo = presencasCadastradas.filter((p) => p.local === item.local);
      blocosDeQuinzena(datasComPresenca(presencasDoPolo)).forEach((b) => b.datas.forEach((d) => idCobrancaDaData.set(d, `pq_${item.local}_${b.indice}`)));
    }
    const cobrancaPorId = new Map(cobrancasPorChamada.map((c) => [c.id, c]));
    const cobrancaDaData = (d) => {
      if (regraPolo?.modelo === 'pacote_mensal') return cobrancaPorId.get(`pm_${item.local}_${d.slice(0, 7)}`) || null;
      return cobrancaPorId.get(idCobrancaDaData.get(d)) || null;
    };

    const linhas = datas.map((data) => {
      const pres = presencasDoAluno.find((p) => p.data === data);
      const situacao = pres ? (pres.presente ? 'presente' : 'falta') : (data > hojeIso ? 'prevista' : 'semChamada');
      return {
        data,
        horario,
        situacao,
        extra: extrasDatas.has(data) && !datasCalendario.includes(data),
        avaliacoes: avaliacoesDoAluno.filter((a) => a.data === data).map((a) => a.texto),
        cobranca: (situacao === 'presente' || (situacao === 'falta' && regraPolo?.modelo === 'ciclo_registro')) ? cobrancaDaData(data) : null,
      };
    });

    const pacote = !!REGRAS_COBRANCA[item.local]?.modelo.startsWith('pacote');
    const cobrancas = cobrancasPorChamada
      .filter((c) => (pacote ? c.poloId === item.local : c.agendamentoId === item.id))
      .filter((c) => dentro(c.vencimento))
      .sort((a, b) => (a.vencimento || '').localeCompare(b.vencimento || ''));
    const soma = (lista) => lista.reduce((t, c) => t + c.valor, 0);

    return {
      item,
      polo: polo?.nome || item.local || '',
      dia,
      horario,
      pacote,
      linhas,
      cobrancas,
      aulas: linhas.filter((l) => l.situacao === 'presente' || l.situacao === 'falta').length,
      presencas: linhas.filter((l) => l.situacao === 'presente').length,
      faltas: linhas.filter((l) => l.situacao === 'falta').length,
      semChamada: linhas.filter((l) => l.situacao === 'semChamada').length,
      avaliacoes: linhas.reduce((t, l) => t + l.avaliacoes.length, 0),
      cobrado: pacote ? null : soma(cobrancas),
      pago: pacote ? null : soma(cobrancas.filter((c) => c.pago)),
      emAberto: pacote ? null : soma(cobrancas.filter((c) => !c.pago)),
    };
  };

  // Resumo de todos os alunos (filtrado por polo, instrumento e período)
  const relatorioAulasAlunos = useMemo(() => {
    return agendamentos
      .filter((item) => !relatorioPoloFiltro || item.local === relatorioPoloFiltro)
      .filter((item) => !relatorioInstrumentoFiltro || item.instrumento === relatorioInstrumentoFiltro)
      .map((item) => {
        const r = montarRelatorioAluno(item);
        return {
          id: item.id,
          nome: item.nome || '',
          polo: r.polo,
          instrumento: item.instrumento || '',
          aulas: r.aulas,
          presencas: r.presencas,
          faltas: r.faltas,
          semChamada: r.semChamada,
          avaliacoes: r.avaliacoes,
          pacote: r.pacote,
          cobrado: r.cobrado,
          pago: r.pago,
          emAberto: r.emAberto,
        };
      })
      .sort((a, b) => a.nome.localeCompare(b.nome));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agendamentos, relatorioPoloFiltro, relatorioInstrumentoFiltro, relatorioMesFiltro, relatorioAulasTodoPeriodo, presencasCadastradas, avaliacoesCadastradas, aulasExtras, cobrancasPorChamada, turmasCadastradas, LOCALIZACOES]);

  // Detalhe de cada aluno (um ou todos, conforme o filtro): aula a aula, com presença,
  // avaliações e o pagamento que cobre cada aula
  const relatorioAulasDetalhesTodos = useMemo(() => {
    return agendamentos
      .filter((item) => !relatorioAlunoFiltro || item.id === relatorioAlunoFiltro)
      .filter((item) => !relatorioPoloFiltro || item.local === relatorioPoloFiltro)
      .filter((item) => !relatorioInstrumentoFiltro || item.instrumento === relatorioInstrumentoFiltro)
      .sort((a, b) => (a.nome || '').localeCompare(b.nome || ''))
      .map((item) => montarRelatorioAluno(item));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agendamentos, relatorioAlunoFiltro, relatorioPoloFiltro, relatorioInstrumentoFiltro, relatorioMesFiltro, relatorioAulasTodoPeriodo, presencasCadastradas, avaliacoesCadastradas, aulasExtras, cobrancasPorChamada, turmasCadastradas, LOCALIZACOES]);

  const renderDetalheAluno = (d) => (
    <div className="space-y-4">
      <div>
        <h3 className="text-base font-bold text-slate-800">{d.item.nome || '(sem nome)'}</h3>
        <p className="text-xs text-slate-500">
          {d.polo} · <span className="capitalize">{d.item.instrumento}</span>{d.horario ? ` · ${d.horario}` : ''}{d.dia ? ` · ${d.dia}` : ''}
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          ['Aulas com chamada', d.aulas],
          ['Presenças', d.presencas],
          ['Faltas', d.faltas],
          ['Sem chamada', d.semChamada],
          ['Avaliações', d.avaliacoes],
          ['Cobrado', d.pacote ? '—' : `R$ ${d.cobrado.toFixed(2)}`],
          ['Pago', d.pacote ? '—' : `R$ ${d.pago.toFixed(2)}`],
          ['Em aberto', d.pacote ? '—' : `R$ ${d.emAberto.toFixed(2)}`],
        ].map(([rotulo, valor]) => (
          <div key={rotulo} className="bg-slate-50 rounded-lg p-2 text-center">
            <p className="text-[10px] uppercase text-slate-500">{rotulo}</p>
            <p className="text-base font-bold text-slate-800">{valor}</p>
          </div>
        ))}
      </div>

      <div>
        <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600 mb-2">Aulas, presença e avaliações</h4>
        {d.linhas.length === 0 ? (
          <p className="text-xs text-slate-400">Nenhuma aula neste período.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-200">
                  <th className="py-2 pr-3">Data</th>
                  <th className="py-2 pr-3">Horário</th>
                  <th className="py-2 pr-3">Presença</th>
                  <th className="py-2 pr-3">Avaliação</th>
                  <th className="py-2 pr-3">Pagamento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {d.linhas.map((l) => (
                  <tr key={l.data}>
                    <td className="py-2 pr-3 font-semibold text-slate-800 whitespace-nowrap">
                      {dataBrAula(l.data)}
                      {l.extra && <span className="ml-1 text-[10px] text-violet-600 font-bold">extra</span>}
                    </td>
                    <td className="py-2 pr-3 text-slate-500 whitespace-nowrap">{l.horario}</td>
                    <td className="py-2 pr-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${estiloSituacaoAula[l.situacao]}`}>{rotuloSituacaoAula[l.situacao]}</span>
                    </td>
                    <td className="py-2 pr-3 text-slate-600">
                      {l.avaliacoes.map((t, i) => <p key={i} className="whitespace-pre-line">{t}</p>)}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      {l.cobranca ? (
                        <>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${l.cobranca.pago ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-800'}`}>{l.cobranca.pago ? 'Pago' : 'A pagar'}</span>
                          <span className="block text-[10px] text-slate-400">R$ {l.cobranca.valor.toFixed(2)} · {l.cobranca.periodo}</span>
                        </>
                      ) : l.situacao === 'presente' ? (
                        <span className="text-[10px] text-slate-400">em andamento</span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div>
        <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600 mb-1">Cobranças{d.pacote ? ' (pacote do polo, compartilhado por todos os alunos)' : ''}</h4>
        {d.cobrancas.length === 0 ? (
          <p className="text-xs text-slate-400">Nenhuma cobrança com vencimento neste período.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-200">
                  <th className="py-2 pr-3">Período</th>
                  <th className="py-2 pr-3">Vencimento</th>
                  <th className="py-2 pr-3 text-right">Valor</th>
                  <th className="py-2 pr-3">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {d.cobrancas.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 pr-3 text-slate-700">{c.periodo}</td>
                    <td className="py-2 pr-3 text-slate-500 whitespace-nowrap">{dataBrAula(c.vencimento)}</td>
                    <td className="py-2 pr-3 text-right font-semibold">R$ {c.valor.toFixed(2)}</td>
                    <td className="py-2 pr-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${c.pago ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-800'}`}>{c.pago ? 'Pago' : 'A pagar'}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );

  // "Chamada/Frequência": agrupa as presenças já registradas  // "Chamada/Frequência": agrupa as presenças já registradas (aba Pauta) por aluno, dentro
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
      .filter((item) => (item.tipoPagamento || 'pacote') === 'individual' && !REGRAS_COBRANCA[item.local])
      .forEach((item) => {
        if (item.pago && (item.dataPagamento || '').startsWith(mes)) {
          garantirPolo(item.local).receita += Number(item.valorCombinado) || 0;
        }
      });

    // Cobranças por chamada pagas no mês (vindas da coleção "cobrancas", a mesma usada
    // pela seção Cobranças e pelo Pix). O valor é o que foi cobrado de fato.
    cobrancasDocs.forEach((c) => {
      if (!c.pago || !(c.dataPagamento || '').startsWith(mes)) return;
      const poloId = c.localId || c.poloId;
      if (!poloId) return;
      garantirPolo(poloId).receita += Number(c.valorPago ?? c.valor) || 0;
    });

    igrejasCadastradas.forEach((igreja) => {
      const poloId = igreja.poloId;
      if (!poloId) return;
      if (REGRAS_COBRANCA[poloId]) return; // polos com regra: receita vem das cobranças por chamada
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
  }, [agendamentos, igrejasCadastradas, despesasCadastradas, metasCadastradas, cobrancasDocs, relatorioMesFiltro, relatorioPoloFiltro]);

  // Agendamentos do próprio aluno logado (as regras do Firestore já garantem
  // que "agendamentos" só traz os dele quando não é admin, mas filtramos de novo por clareza)
  const meusAgendamentos = usuario ? agendamentos.filter(item => item.uid === usuario.uid) : [];
  // E-mail compartilhado (irmãos, pai com filhos): o mesmo login pode ter mais de um aluno.
  const nomesNoMeuLogin = Array.from(new Map(
    meusAgendamentos.filter(i => normalizarTexto(i.nome)).map(i => [normalizarTexto(i.nome), i.nome.trim()])
  ).values());
  const loginCompartilhado = nomesNoMeuLogin.length > 1;
  const saudacaoPortal = nomesNoMeuLogin.length > 1
    ? `${nomesNoMeuLogin.slice(0, -1).join(', ')} e ${nomesNoMeuLogin[nomesNoMeuLogin.length - 1]}`
    : (nomesNoMeuLogin[0] || 'aluno(a)');
  const meusInstrumentos = new Set(meusAgendamentos.map(i => i.instrumento));

  // Igreja logada no Portal da Igreja e os alunos do polo que ela mantém — as regras do
  // Firestore já garantem que "agendamentos" só traz os alunos daquele polo pra essa
  // conta (nunca os alunos de outro polo), igual já acontece pro aluno individual.
  // ("minhaIgreja" agora é calculado bem mais acima, junto com "souAdmin"/"souIgreja",
  // porque o efeito que busca agendamentos/presenças/avaliações precisa dele.)
  const meusAlunosIgreja = minhaIgreja ? agendamentos.filter(item => item.local === minhaIgreja.poloId) : [];

  // Assim que o webhook do Mercado Pago confirmar o pagamento (marcando "pago" no
  // Firestore), o onSnapshot dos agendamentos já traz isso em tempo real — então só
  // fecha sozinho a tela do QR Code do Pix quando detectar que aquele agendamento virou
  // pago, sem precisar o aluno recarregar a página.
  useEffect(() => {
    if (!pixEmAndamento) return;
    const item = agendamentos.find(a => a.id === pixEmAndamento);
    if (item && item.pago) {
      setPixEmAndamento(null);
      setDadosPix(null);
    }
  }, [agendamentos, pixEmAndamento]);

  // Mesma lógica de fechar sozinho, só que pro Pix da igreja (fecha quando o webhook
  // marcar aquela igreja como paga).
  useEffect(() => {
    if (!igrejaComPixAberto) return;
    const igreja = igrejasCadastradas.find(i => i.id === igrejaComPixAberto);
    if (igreja && igreja.pago) {
      setIgrejaComPixAberto(null);
      setDadosPixIgreja(null);
    }
  }, [igrejasCadastradas, igrejaComPixAberto]);

  // Assim que os dados do proprietário chegarem do Firestore, preenche o formulário
  // da aba Configurações com eles (pra você ver o que já está salvo ao abrir a aba).
  useEffect(() => {
    setFormProprietario({
      nome: dadosProprietario.nome,
      cpf: dadosProprietario.cpf,
      endereco: dadosProprietario.endereco
    });
  }, [dadosProprietario.nome, dadosProprietario.cpf, dadosProprietario.endereco]);

  // Card de pagamento de UM aluno — usado tanto pros alunos individuais quanto pros
  // alunos em pacote na aba Pagamentos, pra mostrar sempre os mesmos campos (tipo,
  // forma, data, valor combinado e status) nos dois casos, com o mesmo visual.
  // É uma função comum (não um componente à parte) de propósito: assim o React não
  // recria/perde o foco dos campos a cada letra digitada.
  const renderCardPagamento = (item) => (
    <div key={item.id} className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col justify-between gap-3">
      <div>
        <h3 className="font-bold text-slate-800 text-base">{item.nome}</h3>
        <p className="text-xs text-slate-500 mt-0.5 uppercase">{LOCALIZACOES.find(l => l.id === item.local)?.nome} - {item.instrumento}</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Tipo</label>
          <select
            value={item.tipoPagamento || 'pacote'}
            onChange={(e) => alterarTipoPagamento(item.id, e.target.value)}
            className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
          >
            <option value="pacote">Pacote</option>
            <option value="individual">Individual</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Forma</label>
          <select
            value={item.formaPagamento || 'pix'}
            onChange={(e) => alterarFormaPagamento(item.id, e.target.value)}
            className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
          >
            <option value="pix">Pix</option>
            <option value="dinheiro">Dinheiro</option>
            <option value="outro">Outro</option>
          </select>
        </div>
      </div>

      <div>
        <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Data do pagamento</label>
        <input
          type="date"
          value={item.dataPagamento || ''}
          onChange={(e) => alterarDataPagamento(item.id, e.target.value)}
          className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
        />
      </div>


      <div>
        <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Valor combinado (R$) — pro Pix online</label>
        <div className="flex items-center gap-2">
          <input
            type="number"
            step="0.01"
            min="0"
            value={item.valorCombinado ?? ''}
            onChange={(e) => alterarValorCombinado(item.id, e.target.value)}
            placeholder="0,00"
            className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
          />
          <button
            type="button"
            onClick={() => alterarValorCombinado(item.id, String(valorSugeridoRecibo(item, LOCALIZACOES.find(l => l.id === item.local))))}
            className="shrink-0 text-[10px] font-semibold text-emerald-700 hover:text-emerald-900 underline whitespace-nowrap"
          >
            usar sugestão
          </button>
        </div>
        <p className="text-[10px] text-slate-400 mt-0.5">
          {item.valorCombinado ? 'O aluno já pode pagar esse valor pelo Portal do Aluno.' : 'Sem valor definido, o aluno não vê o botão de pagar online ainda.'}
        </p>
      </div>

      {REGRAS_COBRANCA[item.local] ? (
        <CobrancasDoAluno
          lista={cobrancasPorChamada.filter((c) => c.agendamentoId === item.id)}
          onAlternar={alternarCobrancaPaga}
        />
      ) : (
      <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
        <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${item.pago ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
          {item.pago ? 'PAGO ✓' : 'PENDENTE ✕'}
        </span>
        <button
          onClick={() => alternarPagamento(item.id, item.pago)}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${item.pago ? 'bg-amber-600 hover:bg-amber-700 text-white' : 'bg-green-600 hover:bg-green-700 text-white'}`}
        >
          {item.pago ? 'Marcar Pendente' : 'Marcar como Pago'}
        </button>
      </div>
      )}

      {item.dataPagamento && (
        (item.tipoPagamento || 'pacote') === 'individual' ? (
          <button
            onClick={() => abrirRecibo(item)}
            className="w-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" /> Gerar Recibo
          </button>
        ) : (
          <p className="text-[11px] text-slate-400 italic text-center">
            Pagamento em pacote — o recibo sai em nome da igreja mantenedora, na aba Igrejas.
          </p>
        )
      )}
    </div>
  );

  return (
    <>
      {!estaOnline && (
        <div className="fixed top-0 left-0 right-0 z-[9998] bg-amber-500 text-white text-center text-xs sm:text-sm font-semibold py-1.5 px-3 shadow-md">
          Sem internet no momento — você continua vendo os dados já carregados e qualquer ação (como marcar presença) fica guardada e é enviada automaticamente quando a internet voltar.
        </div>
      )}
      {mostrarVinheta && (
        <div className="fixed inset-0 z-[9999] bg-black flex items-center justify-center">
          <video
            ref={videoVinhetaRef}
            src="/vinheta-logo.mp4"
            playsInline
            onEnded={() => setMostrarVinheta(false)}
            onClick={() => {
              // Tocar em qualquer parte do vídeo também ativa o som — um clique
              // direto da pessoa sempre é permitido pelo navegador, mesmo quando
              // o autoplay com som (tentado sozinho no useEffect) foi bloqueado.
              if (videoVinhetaRef.current && videoVinhetaRef.current.muted) {
                videoVinhetaRef.current.muted = false;
                setSomVinhetaAtivado(true);
              }
            }}
            className="w-full h-full object-contain"
          />
          <button
            type="button"
            onClick={() => setMostrarVinheta(false)}
            className="absolute top-4 right-4 sm:top-6 sm:right-6 bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold px-3 py-1.5 rounded-full border border-white/30 transition backdrop-blur-sm"
          >
            Pular ›
          </button>
          {!somVinhetaAtivado && (
            <button
              type="button"
              onClick={() => {
                if (videoVinhetaRef.current) {
                  videoVinhetaRef.current.muted = false;
                }
                setSomVinhetaAtivado(true);
              }}
              className="absolute bottom-4 right-4 sm:bottom-6 sm:right-6 bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold px-3 py-1.5 rounded-full border border-white/30 transition backdrop-blur-sm animate-pulse"
            >
              🔇 Ativar som
            </button>
          )}
        </div>
      )}
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans">
      <header className="bg-emerald-800 text-white shadow-md print:hidden">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-col sm:flex-row justify-between items-center gap-2">
          <div className="flex items-center gap-3">
            <img src="/logo-acordes-de-davi.svg" alt="Logo Acordes de Davi" className="w-12 h-12 shrink-0 print:hidden" />
            <div>
              <h1 className="text-xl font-bold">Projeto Acordes de Davi</h1>
              <p className="text-xs text-emerald-200">Gestão, Frequência, Pagamentos e Certificados</p>
            </div>
          </div>
          <nav className="flex items-center gap-2 flex-wrap">
            <button 
              onClick={() => setAbaAtiva('painel')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'painel' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
            >
              Visão Geral
            </button>

            {souAdmin && (
              <>
                <button
                  onClick={() => setAbaAtiva('gerenciar')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'gerenciar' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <Settings className="w-4 h-4" /> Gestão
                </button>
                <button
                  onClick={() => setAbaAtiva('pauta')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'pauta' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <CheckSquare className="w-4 h-4" /> Chamada
                </button>
                <button
                  onClick={() => setAbaAtiva('avaliacoes')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'avaliacoes' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <Star className="w-4 h-4" /> Avaliações
                </button>
                <button
                  onClick={() => setAbaAtiva('pagamentos')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'pagamentos' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <DollarSign className="w-4 h-4" /> Pagamentos
                </button>
                <button
                  onClick={() => setAbaAtiva('certificados')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'certificados' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <Award className="w-4 h-4" /> Certificados
                </button>
                <button
                  onClick={() => setAbaAtiva('horarios')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'horarios' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <Clock className="w-4 h-4" /> Horários
                </button>
                <button
                  onClick={() => setAbaAtiva('vagas')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'vagas' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <ClipboardList className="w-4 h-4" /> Vagas
                </button>
                <button
                  onClick={() => setAbaAtiva('banda')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'banda' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <Users className="w-4 h-4" /> Banda
                </button>
                <button
                  onClick={() => setAbaAtiva('financeiro')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'financeiro' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <TrendingUp className="w-4 h-4" /> Financeiro
                </button>
                <button
                  onClick={() => setAbaAtiva('igrejas')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'igrejas' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <BookOpen className="w-4 h-4" /> Igrejas
                </button>
                <button
                  onClick={() => setAbaAtiva('materiais')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'materiais' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <Upload className="w-4 h-4" /> Materiais
                </button>
                <button
                  onClick={() => setAbaAtiva('configuracoes')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'configuracoes' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <Settings className="w-4 h-4" /> Configurações
                </button>
                <button
                  onClick={() => setAbaAtiva('relatorios')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'relatorios' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <FileText className="w-4 h-4" /> Relatórios
                </button>
              </>
            )}

            <button
              onClick={() => setAbaAtiva('novo')}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'novo' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
            >
              <PlusCircle className="w-4 h-4" /> Novo Cadastro
            </button>

            {souAluno && (
              <button
                onClick={() => setAbaAtiva('portal')}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'portal' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
              >
                <User className="w-4 h-4" /> Meu Portal
              </button>
            )}

            {souIgreja && (
              <button
                onClick={() => setAbaAtiva('portalIgreja')}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'portalIgreja' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
              >
                <BookOpen className="w-4 h-4" /> Portal da Igreja
              </button>
            )}

            {!souAluno && !souAdmin && !souIgreja && (
              <>
                <button
                  onClick={() => setAbaAtiva('loginAluno')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'loginAluno' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <LogIn className="w-4 h-4" /> Portal do Aluno
                </button>
                <button
                  onClick={() => setAbaAtiva('loginIgreja')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'loginIgreja' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <LogIn className="w-4 h-4" /> Portal da Igreja
                </button>
              </>
            )}

            {usuario && !usuario.isAnonymous ? (
              <button
                onClick={fazerLogout}
                className="flex items-center gap-1 bg-red-700 hover:bg-red-800 text-white px-3 py-1.5 rounded-lg text-sm font-medium transition ml-2"
              >
                <LogOut className="w-4 h-4" /> Sair
              </button>
            ) : (
              <button
                onClick={() => setAbaAtiva('login')}
                className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium transition ml-2 opacity-70 hover:opacity-100 ${abaAtiva === 'login' ? 'bg-emerald-900 text-white' : 'bg-emerald-700 hover:bg-emerald-600'}`}
                title="Acesso restrito à coordenação"
              >
                <LogIn className="w-3.5 h-3.5" /> Admin
              </button>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 print:p-0 print:max-w-none">
        {abaAtiva === 'painel' && (
          souAdmin ? (
            <div className="space-y-6">
              <div className="bg-white border-l-4 border-emerald-600 p-4 rounded-r-xl shadow-sm text-center">
                <p className="italic text-slate-700 font-medium">
                  "E sucedia que, quando o espírito maligno da parte de Deus vinha sobre Saul, Davi tomava a harpa, e a touxia com a sua mão; então Saul andava aliviado, e se sentia melhor, e o espírito maligno se retirava dele."
                </p>
                <span className="block mt-2 text-xs font-bold text-emerald-800 uppercase tracking-wide">1 Samuel 16:23</span>
              </div>

              <div className="flex justify-between items-center">
                <h2 className="text-lg font-bold text-slate-700">Alunos e Aulas Cadastradas</h2>
                <span className="text-xs bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full font-medium">
                  {agendamentos.length} {agendamentos.length === 1 ? 'aluno' : 'alunos'}
                </span>
              </div>

              {loading ? (
                <div className="text-center py-12 text-slate-400">Carregando dados em tempo real...</div>
              ) : agendamentos.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-xl border border-dashed border-slate-300 p-6">
                  <Music className="w-12 h-12 text-slate-300 mx-auto mb-2" />
                  <p className="text-slate-500 font-medium">Nenhum aluno cadastrado no sistema.</p>
                  <button
                    onClick={() => setAbaAtiva('novo')}
                    className="mt-4 inline-flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 transition"
                  >
                    Cadastrar Primeiro Aluno
                  </button>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {agendamentos.map((item) => (
                    <div key={item.id} className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col justify-between">
                      <div>
                        <div className="flex justify-between items-start mb-2">
                          <span className="text-xs font-semibold px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded uppercase">
                            {LOCALIZACOES.find(l => l.id === item.local)?.nome || item.local}
                          </span>
                          <span className="text-xs text-slate-400 font-medium">{formatarHorario({ ...item, dia: diaDoAgendamento(item) })}</span>
                        </div>
                        <h3 className="font-bold text-slate-800 text-base">{item.nome}</h3>
                        <p className="text-xs text-slate-500 mt-0.5">Telefone: {item.telefone || 'Não informado'}</p>
                      </div>
                      <div className="mt-4 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                        <div className="flex items-center gap-1.5">
                          <Music className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="capitalize font-medium">{item.instrumento}</span>
                        </div>
                        <span className={`px-2 py-0.5 rounded font-medium ${item.pago ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                          {item.pago ? 'Pago' : 'Pendente'} ({item.tipoPagamento || 'pacote'})
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-8">
              <div className="bg-white border-l-4 border-emerald-600 p-4 rounded-r-xl shadow-sm text-center">
                <p className="italic text-slate-700 font-medium">
                  "E sucedia que, quando o espírito maligno da parte de Deus vinha sobre Saul, Davi tomava a harpa, e a touxia com a sua mão; então Saul andava aliviado, e se sentia melhor, e o espírito maligno se retirava dele."
                </p>
                <span className="block mt-2 text-xs font-bold text-emerald-800 uppercase tracking-wide">1 Samuel 16:23</span>
              </div>

              <div className="text-center max-w-2xl mx-auto space-y-3">
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-800">
                  Projeto <span className="text-emerald-600">Acordes de Davi</span>
                </h2>
                <p className="text-slate-600 text-sm sm:text-base">
                  A Música Transforma Vidas. Escolha o polo mais próximo de você, agende seu horário e venha fazer parte.
                </p>
                <button
                  onClick={() => setAbaAtiva('novo')}
                  className="inline-flex items-center gap-2 bg-emerald-600 text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-emerald-700 transition shadow-sm"
                >
                  Ver Polos e Agendar
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                {LOCALIZACOES.map((local) => {
                  const lotado = poloEstaLotado(local.id);
                  return (
                    <div key={local.id} className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 text-center hover:shadow-md transition flex flex-col items-center">
                      <MapPin className="w-8 h-8 text-emerald-600 mb-2" />
                      <h3 className="font-bold text-slate-800">{local.nome}</h3>
                      <p className="text-xs text-slate-500 mt-2 flex-1">{local.descricao}</p>
                      {lotado ? (
                        <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          Sem horário disponível
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setPoloSelecionado(local.id);
                            setInstrumentoSelecionado('');
                            setVagaSelecionada('');
                            setAbaAtiva('novo');
                          }}
                          className="mt-4 text-xs font-semibold text-emerald-700 hover:text-emerald-800 underline"
                        >
                          Agendar aqui
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )
        )}

        {abaAtiva === 'gerenciar' && (
          <div className="space-y-6 bg-white p-6 rounded-xl shadow-sm border border-slate-200">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-600 to-emerald-700 flex items-center justify-center shadow-sm shrink-0">
                  <Settings className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-800">Painel de Gestão Geral</h2>
                  <p className="text-xs text-slate-500">Gerencie todos os alunos cadastrados.</p>
                </div>
              </div>
              <button
                onClick={() => setAbaAtiva('novo')}
                className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition flex items-center gap-2 shadow-sm shrink-0"
              >
                <PlusCircle className="w-4 h-4" /> Adicionar Novo Aluno
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-3">
              <div className="flex items-center gap-3">
                <Users className="w-6 h-6 text-emerald-600 shrink-0" />
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Exportar contatos por polo (pra WhatsApp)</h3>
                  <p className="text-xs text-slate-500">
                    Baixa um arquivo .vcf (cartão de contato) por polo. Importe esse arquivo no app de
                    Contatos do seu celular — os alunos aparecem como contatos normais e daí já dá pra
                    selecionar todos de um polo de uma vez pra criar um grupo ou lista de transmissão no WhatsApp.
                    Também dá pra baixar a mesma lista em PDF, pra imprimir ou compartilhar.
                  </p>
                </div>
              </div>
              {contatosUnicosPorPolo.size === 0 ? (
                <p className="text-xs text-slate-400 italic">Nenhum aluno com telefone cadastrado ainda.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {LOCALIZACOES.map(local => {
                    const qtd = contatosUnicosPorPolo.get(local.id)?.size || 0;
                    if (qtd === 0) return null;
                    return (
                      <div key={local.id} className="inline-flex items-stretch rounded-lg overflow-hidden border border-slate-300 shadow-sm">
                        <button
                          onClick={() => exportarContatosPolo(local.id)}
                          title={`Baixar contatos (.vcf) — ${local.nome}`}
                          className="bg-white hover:bg-slate-100 text-slate-700 px-3 py-2 text-xs font-semibold transition inline-flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" /> {local.nome} ({qtd})
                        </button>
                        <button
                          onClick={() => exportarContatosPdfPolo(local.id)}
                          title={`Baixar contatos (.pdf) — ${local.nome}`}
                          className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-2 text-xs font-semibold transition inline-flex items-center gap-1 border-l border-slate-300"
                        >
                          <FileText className="w-3.5 h-3.5" /> PDF
                        </button>
                      </div>
                    );
                  })}
                  <div className="inline-flex items-stretch rounded-lg overflow-hidden shadow-sm">
                    <button
                      onClick={exportarContatosTodosPolos}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 text-xs font-semibold transition inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" /> Todos os polos (um arquivo só)
                    </button>
                    <button
                      onClick={exportarContatosPdfTodosPolos}
                      title="Baixar contatos (.pdf) — todos os polos"
                      className="bg-emerald-800 hover:bg-emerald-900 text-white px-2.5 py-2 text-xs font-semibold transition inline-flex items-center gap-1 border-l border-emerald-600"
                    >
                      <FileText className="w-3.5 h-3.5" /> PDF
                    </button>
                  </div>
                </div>
              )}
            </div>

            {souAdmin && (() => {
              const { divergentes, semLogin, compartilhadosPendentes, compartilhadosAprovados } = gruposAcessoPortal;
              const claros = divergentes.filter(g => g.obvio).length;
              const temProblema = divergentes.length > 0 || compartilhadosPendentes.length > 0;
              return (
                <div className={`p-4 rounded-xl border space-y-3 ${temProblema ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-200'}`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <KeyRound className={`w-5 h-5 shrink-0 ${temProblema ? 'text-amber-600' : 'text-slate-500'}`} />
                      <div>
                        <h3 className={`text-sm font-bold ${temProblema ? 'text-amber-900' : 'text-slate-700'}`}>Acesso ao Portal do Aluno</h3>
                        <p className="text-xs text-slate-600">
                          {divergentes.length > 0
                            ? `${divergentes.length} aluno(s) com aula que não aparece no portal`
                            : 'Nenhum aluno com aula fora do portal'}
                          {compartilhadosPendentes.length > 0 ? ` · ${compartilhadosPendentes.length} e-mail(s) compartilhado(s) aguardando aprovação` : ''}
                          {semLogin.length > 0 ? ` · ${semLogin.length} aluno(s) ainda sem login` : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => { setPainelAcessoAberto(v => !v); setMensagemAcesso(null); }}
                      className="bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1 shrink-0"
                    >
                      <ChevronDown className={`w-3.5 h-3.5 transition ${painelAcessoAberto ? 'rotate-180' : ''}`} />
                      {painelAcessoAberto ? 'Fechar' : 'Revisar e corrigir'}
                    </button>
                  </div>

                  {painelAcessoAberto && (
                    <div className="space-y-4">
                      <p className="text-xs text-slate-600">
                        O portal mostra só as aulas ligadas ao login do aluno. Quando o mesmo aluno tem uma aula sem login (ex.: veio da migração/planilha) ou com outro login (cadastrou 2 vezes com e-mails diferentes), essa aula some do portal dele. Corrigir aqui só liga as aulas ao login certo — nada é apagado, e presenças e avaliações vão junto.
                      </p>

                      {mensagemAcesso && (
                        <div className={`text-xs p-2.5 rounded border ${mensagemAcesso.tipo === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>
                          {mensagemAcesso.texto}
                        </div>
                      )}

                      {compartilhadosPendentes.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-bold text-slate-700 uppercase">E-mail compartilhado — aguardando aprovação</p>
                          <p className="text-xs text-slate-500">
                            Alunos diferentes entraram com o mesmo e-mail (irmãos, pai com filhos, banda). Eles já estão usando — aprove se estiver tudo certo, ou tire do e-mail quem não devia estar ali.
                          </p>
                          {compartilhadosPendentes.map(renderCompartilhado)}
                        </div>
                      )}

                      {divergentes.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <p className="text-xs font-bold text-slate-700 uppercase">Aulas fora do portal (mesmo aluno)</p>
                            {claros > 0 && (
                              <button
                                onClick={corrigirCasosClaros}
                                disabled={corrigindoAcesso !== null}
                                className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-3 py-1.5 rounded text-xs font-medium transition inline-flex items-center gap-1"
                              >
                                <CheckCircle className="w-3.5 h-3.5" /> Corrigir os {claros} caso(s) claro(s) de uma vez
                              </button>
                            )}
                          </div>
                          {divergentes.map(g => (
                            <div key={g.chave} className="bg-white border border-amber-200 rounded-lg p-3 space-y-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-xs font-bold text-slate-800">{g.itens[0].nome}{g.itens[0].telefone ? ` · ${g.itens[0].telefone}` : ''}</p>
                                {g.uids.length > 1 && <span className="text-[10px] font-semibold uppercase bg-red-100 text-red-700 px-1.5 py-0.5 rounded">{g.uids.length} logins diferentes</span>}
                                {g.semUid > 0 && <span className="text-[10px] font-semibold uppercase bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">{g.semUid} aula(s) sem login</span>}
                                {!g.claro && <span className="text-[10px] font-semibold uppercase bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">confira: telefone faltando</span>}
                              </div>
                              <div className="space-y-1">
                                {g.itens.map(item => (
                                  <div key={item.id} className="text-xs bg-slate-50 border border-slate-200 rounded px-2 py-1.5 text-slate-600 flex justify-between gap-2">
                                    <span>{descreverAula(item)}</span>
                                    <span className={`shrink-0 ${item.uid ? 'text-emerald-700' : 'text-amber-700'}`}>
                                      {item.uid ? (contasLogin[item.uid]?.email || 'com login') : 'sem login'}
                                    </span>
                                  </div>
                                ))}
                              </div>
                              {renderEscolhaConta(g.chave, g.itens)}
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                        <p className="text-xs font-bold text-slate-700 uppercase">Correção manual</p>
                        <p className="text-xs text-slate-500">
                          Para quando o nome ou telefone foi digitado diferente em cada aula (e por isso não apareceu acima), ou para colocar 2 ou mais alunos no mesmo e-mail. Busque, marque as aulas e escolha o login — se forem alunos diferentes, o sistema pede sua confirmação.
                        </p>
                        <input
                          type="text"
                          placeholder="Buscar aluno pelo nome (ex.: Abner)"
                          value={buscaAcessoManual}
                          onChange={(e) => setBuscaAcessoManual(e.target.value)}
                          className="w-full sm:w-80 px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                        />
                        {alunosAcessoManual.length > 0 && (
                          <div className="space-y-1 max-h-64 overflow-y-auto">
                            {alunosAcessoManual.map(item => (
                              <label key={item.id} className="flex items-center gap-2 text-xs bg-slate-50 border border-slate-200 rounded px-2 py-1.5 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={selecaoAcessoManual.includes(item.id)}
                                  onChange={(e) => setSelecaoAcessoManual(prev => e.target.checked ? [...prev, item.id] : prev.filter(id => id !== item.id))}
                                />
                                <span className="text-slate-700 font-medium">{item.nome}</span>
                                <span className="text-slate-500">{descreverAula(item)}</span>
                                <span className={`ml-auto shrink-0 ${item.uid ? 'text-emerald-700' : 'text-amber-700'}`}>
                                  {item.uid ? (contasLogin[item.uid]?.email || 'com login') : 'sem login'}
                                </span>
                              </label>
                            ))}
                          </div>
                        )}
                        {normalizarTexto(buscaAcessoManual).length >= 2 && alunosAcessoManual.length === 0 && (
                          <p className="text-xs text-slate-400">Nenhum aluno com esse nome.</p>
                        )}
                        {selecaoAcessoManual.length > 0 &&
                          renderEscolhaConta('manual', agendamentos.filter(a => selecaoAcessoManual.includes(a.id)))}
                      </div>

                      {compartilhadosAprovados.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-slate-700 uppercase">E-mails compartilhados aprovados ({compartilhadosAprovados.length})</p>
                            <button onClick={() => setMostrarCompartilhadosAprovados(v => !v)} className="text-xs text-emerald-700 hover:underline">
                              {mostrarCompartilhadosAprovados ? 'Esconder' : 'Mostrar'}
                            </button>
                          </div>
                          {mostrarCompartilhadosAprovados && compartilhadosAprovados.map(renderCompartilhado)}
                        </div>
                      )}

                      {semLogin.length > 0 && (
                        <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-slate-700 uppercase">Alunos sem login ({semLogin.length})</p>
                            <button
                              onClick={() => setMostrarSemLogin(v => !v)}
                              className="text-xs text-emerald-700 hover:underline"
                            >
                              {mostrarSemLogin ? 'Esconder' : 'Mostrar'}
                            </button>
                          </div>
                          <p className="text-xs text-slate-500">
                            Esses alunos não conseguem entrar no portal (nenhuma aula deles tem login). Defina um e-mail e senha pra liberar — todas as aulas do aluno ficam no mesmo login.
                          </p>
                          {mostrarSemLogin && semLogin.map(g => (
                            <div key={g.chave} className="border border-slate-200 rounded-lg p-2.5 space-y-2">
                              <p className="text-xs font-bold text-slate-800">{g.itens[0].nome}{g.itens[0].telefone ? ` · ${g.itens[0].telefone}` : ''}</p>
                              {g.itens.map(item => (
                                <p key={item.id} className="text-xs text-slate-500">{descreverAula(item)}</p>
                              ))}
                              {renderEscolhaConta(g.chave, g.itens)}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {gruposDuplicados.length > 0 && (
              <div className="bg-red-50 border border-red-200 p-4 rounded-xl space-y-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
                  <h3 className="text-sm font-bold text-red-900">
                    {gruposDuplicados.length} possível{gruposDuplicados.length > 1 ? 'is' : ''} cadastro{gruposDuplicados.length > 1 ? 's' : ''} duplicado{gruposDuplicados.length > 1 ? 's' : ''} (mesmo nome + telefone)
                  </h3>
                </div>
                <p className="text-xs text-red-700 -mt-2">
                  Revise cada grupo: se for engano, exclua o registro que não devia ficar. Se for de propósito — o mesmo aluno com 2 aulas por semana em dias diferentes — clique em "Não é duplicado" pra tirar o aviso sem excluir nada.
                </p>
                <div className="space-y-3">
                  {gruposDuplicados.map((grupo, i) => (
                    <div key={i} className="bg-white border border-red-200 rounded-lg p-3">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <p className="text-xs font-bold text-slate-700">{grupo[0].nome} · {grupo[0].telefone}</p>
                        <button
                          onClick={() => aprovarGrupoDuplicado(grupo)}
                          className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded text-xs font-medium transition inline-flex items-center gap-1 shrink-0"
                        >
                          <CheckCircle className="w-3 h-3" /> Não é duplicado (aulas diferentes)
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {grupo.map(item => (
                          <div key={item.id} className="flex items-center justify-between gap-3 text-xs bg-slate-50 border border-slate-200 rounded p-2">
                            <span className="text-slate-600">
                              {LOCALIZACOES.find(l => l.id === item.local)?.nome || item.local} · {item.instrumento} · {formatarHorario({ ...item, dia: diaDoAgendamento(item) })} · {item.pago ? 'Pago' : 'Pendente'}
                            </span>
                            <button
                              onClick={() => excluirAgendamento(item.id)}
                              className="bg-red-50 hover:bg-red-100 text-red-600 px-2.5 py-1 rounded text-xs font-medium transition inline-flex items-center gap-1 shrink-0"
                            >
                              <Trash2 className="w-3 h-3" /> Excluir este
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Filtrar por Polo</label>
                <select 
                  value={filtroLocal}
                  onChange={(e) => setFiltroLocal(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="todos">Todos os Polos</option>
                  {LOCALIZACOES.map(l => (
                    <option key={l.id} value={l.id}>{l.nome}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Filtrar por Instrumento</label>
                <select 
                  value={filtroInstrumento}
                  onChange={(e) => setFiltroInstrumento(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="todos">Todos os Instrumentos</option>
                  {INSTRUMENTOS.map((inst) => (
                    <option key={inst.id} value={inst.id}>{nomeInstrumento(inst.id, INSTRUMENTOS)}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase bg-slate-50">
                    <th className="p-3">Aluno</th>
                    <th className="p-3">Polo / Instrumento</th>
                    <th className="p-3">Horário</th>
                    <th className="p-3">Pagamento</th>
                    <th className="p-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {agendamentosFiltrados.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50 transition">
                      <td className="p-3">
                        <div className="font-bold text-slate-800">{item.nome}</div>
                        <div className="text-xs text-slate-500">{item.telefone || 'Sem telefone'}</div>
                      </td>
                      <td className="p-3">
                        <div className="text-xs font-semibold uppercase text-emerald-700">
                          {LOCALIZACOES.find(l => l.id === item.local)?.nome}
                        </div>
                        <div className="text-xs capitalize text-slate-500">{item.instrumento}</div>
                      </td>
                      <td className="p-3 text-xs text-slate-600">
                        {formatarHorario({ ...item, dia: diaDoAgendamento(item) })}
                      </td>
                      <td className="p-3">
                        <span className={`text-xs px-2 py-1 rounded font-medium uppercase ${item.pago ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
                          {item.tipoPagamento || 'pacote'} - {item.pago ? 'Pago' : 'Pendente'}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => iniciarAdicaoHorario(item)}
                            title="Adicionar outro horário pra esse aluno, com o mesmo login — sem recadastrar"
                            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1"
                          >
                            <PlusCircle className="w-3.5 h-3.5" /> Horário
                          </button>
                          <button
                            onClick={() => iniciarEdicaoAluno(item)}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Editar
                          </button>
                          <button
                            onClick={() => excluirAgendamento(item.id)}
                            className="bg-red-50 hover:bg-red-100 text-red-600 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Excluir
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Janela de alterações de cadastro do aluno — fica fora da tabela de propósito
            (renderizada uma vez só, no nível geral da tela), pra não depender de inputs
            espalhados em várias células da tabela junto com uma lista que atualiza em
            tempo real. Abre por cima de qualquer aba, sempre que "editandoAluno" existir. */}
        {editandoAluno && (
          <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
              <form onSubmit={salvarEdicaoAluno} className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                    <Pencil className="w-5 h-5 text-emerald-600" /> Alterar cadastro
                  </h3>
                  <button
                    type="button"
                    onClick={cancelarEdicaoAluno}
                    className="text-slate-400 hover:text-slate-600 text-sm font-bold"
                  >
                    ✕
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Nome</label>
                  <input
                    type="text"
                    value={editandoAluno.nome}
                    onChange={(e) => setEditandoAluno({ ...editandoAluno, nome: e.target.value })}
                    autoFocus
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Telefone</label>
                  <input
                    type="text"
                    value={editandoAluno.telefone}
                    onChange={(e) => setEditandoAluno({ ...editandoAluno, telefone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Polo</label>
                    <select
                      value={editandoAluno.local}
                      onChange={(e) => setEditandoAluno({ ...editandoAluno, local: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                    >
                      {LOCALIZACOES.map((polo) => (
                        <option key={polo.id} value={polo.id}>{polo.nome}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Instrumento</label>
                    <select
                      value={editandoAluno.instrumento}
                      onChange={(e) => setEditandoAluno({ ...editandoAluno, instrumento: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                    >
                      {INSTRUMENTOS.map((inst) => (
                        <option key={inst.id} value={inst.id}>{nomeInstrumento(inst.id, INSTRUMENTOS)}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <p className="text-[11px] text-amber-600 -mt-2">Trocando o polo/instrumento, escolha a turma e o horário novos abaixo.</p>

                {(() => {
                  const turmasDoPoloInstrumento = turmasCadastradas.filter(
                    (t) => t.local === editandoAluno.local && t.instrumento === editandoAluno.instrumento
                  );
                  const turmaEscolhida = turmasDoPoloInstrumento.find((t) => t.dia === editandoAluno.dia);
                  const horariosDaTurma = turmaEscolhida?.horarios || [];
                  return (
                    <div className="grid grid-cols-1 gap-3 pt-1">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Turma (dia)</label>
                        <select
                          value={editandoAluno.dia}
                          onChange={(e) => setEditandoAluno({ ...editandoAluno, dia: e.target.value, horarioValue: '' })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                        >
                          <option value="">Selecione a turma...</option>
                          {turmasDoPoloInstrumento.map((t) => (
                            <option key={t.id} value={t.dia}>{t.dia}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Horário</label>
                        <select
                          value={editandoAluno.horarioValue}
                          onChange={(e) => setEditandoAluno({ ...editandoAluno, horarioValue: e.target.value })}
                          disabled={!editandoAluno.dia}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100"
                        >
                          <option value="">Selecione o horário...</option>
                          {horariosDaTurma.map((h) => {
                            const idVaga = `vaga-${editandoAluno.local}-${editandoAluno.instrumento}-${editandoAluno.dia}-${h.value}`;
                            const ocupado = vagasOcupadas.includes(idVaga) && idVaga !== editandoAluno.slotIdOriginal;
                            return (
                              <option key={h.value} value={h.value} disabled={ocupado}>
                                {h.label}{ocupado ? ' (ocupado)' : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                      <p className="text-[11px] text-slate-400 -mt-1">
                        Trocando a turma/horário, a vaga antiga é liberada e a nova é reservada automaticamente ao salvar.
                      </p>
                    </div>
                  );
                })()}

                <div className="pt-3 border-t border-slate-200">
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Corrigir login (opcional)</label>
                  <input
                    type="email"
                    value={editandoAluno.novoEmail}
                    onChange={(e) => setEditandoAluno({ ...editandoAluno, novoEmail: e.target.value })}
                    placeholder="Novo e-mail de login"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm mb-2 focus:ring-2 focus:ring-emerald-500"
                  />
                  <input
                    type="text"
                    value={editandoAluno.novaSenha}
                    onChange={(e) => setEditandoAluno({ ...editandoAluno, novaSenha: e.target.value })}
                    placeholder="Nova senha (6+ caracteres)"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">Deixe os dois em branco pra manter o e-mail/senha atuais.</p>
                </div>

                <div className="pt-3 border-t border-slate-200">
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Avaliação de desempenho (opcional)</label>
                  <input
                    type="date"
                    value={novaAvaliacao.data}
                    onChange={(e) => setNovaAvaliacao({ ...novaAvaliacao, data: e.target.value })}
                    className="px-3 py-2 border border-slate-300 rounded-lg text-sm mb-2 focus:ring-2 focus:ring-emerald-500"
                  />
                  <textarea
                    value={novaAvaliacao.texto}
                    onChange={(e) => setNovaAvaliacao({ ...novaAvaliacao, texto: e.target.value })}
                    placeholder="Ex: Já toca os acordes G, C e D com troca rápida entre eles..."
                    rows={2}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    disabled={salvandoAvaliacao || !novaAvaliacao.texto.trim()}
                    onClick={() => adicionarAvaliacao(editandoAluno, novaAvaliacao.data, novaAvaliacao.texto)}
                    className="mt-2 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-700 px-3 py-1.5 rounded-lg text-xs font-semibold transition"
                  >
                    {salvandoAvaliacao ? 'Salvando...' : 'Adicionar avaliação'}
                  </button>

                  {(() => {
                    const avaliacoesDoAluno = avaliacoesCadastradas
                      .filter((a) => a.agendamentoId === editandoAluno.id)
                      .sort((a, b) => (a.data < b.data ? 1 : -1));
                    if (avaliacoesDoAluno.length === 0) return null;
                    return (
                      <div className="mt-3 space-y-2 max-h-40 overflow-y-auto">
                        {avaliacoesDoAluno.map((a) => (
                          avaliacaoEmEdicao && avaliacaoEmEdicao.id === a.id ? (
                            <div key={a.id} className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-xs space-y-1.5">
                              <input
                                type="date"
                                value={avaliacaoEmEdicao.data}
                                onChange={(e) => setAvaliacaoEmEdicao({ ...avaliacaoEmEdicao, data: e.target.value })}
                                className="px-2 py-1 border border-slate-300 rounded text-xs"
                              />
                              <textarea
                                value={avaliacaoEmEdicao.texto}
                                onChange={(e) => setAvaliacaoEmEdicao({ ...avaliacaoEmEdicao, texto: e.target.value })}
                                rows={2}
                                className="w-full px-2 py-1 border border-slate-300 rounded text-xs"
                              />
                              <div className="flex gap-2 justify-end">
                                <button
                                  type="button"
                                  onClick={() => setAvaliacaoEmEdicao(null)}
                                  className="text-slate-500 hover:text-slate-700 font-semibold px-2 py-1"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  disabled={salvandoAvaliacao || !avaliacaoEmEdicao.texto.trim()}
                                  onClick={() => salvarEdicaoAvaliacao(avaliacaoEmEdicao.id, avaliacaoEmEdicao.data, avaliacaoEmEdicao.texto)}
                                  className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold px-3 py-1 rounded"
                                >
                                  {salvandoAvaliacao ? 'Salvando...' : 'Salvar'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div key={a.id} className="flex items-start justify-between gap-2 p-2 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                              <div>
                                <p className="font-semibold text-emerald-700">{formatarDataCalendario(a.data)}</p>
                                <p className="text-slate-600 whitespace-pre-wrap">{a.texto}</p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setAvaliacaoEmEdicao({ id: a.id, data: a.data, texto: a.texto })}
                                  className="text-slate-400 hover:text-emerald-600"
                                  title="Editar avaliação"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removerAvaliacao(a.id)}
                                  className="text-slate-400 hover:text-red-500 font-bold"
                                  title="Excluir avaliação"
                                >
                                  ✕
                                </button>
                              </div>
                            </div>
                          )
                        ))}
                      </div>
                    );
                  })()}
                </div>

                {erroEdicaoAluno && (
                  <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-3 py-2">
                    {erroEdicaoAluno}
                  </div>
                )}

                <div className="flex gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={salvandoEdicaoAluno}
                    className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-4 py-2 rounded-lg text-sm font-bold transition"
                  >
                    {salvandoEdicaoAluno ? 'Salvando...' : 'Salvar alterações'}
                  </button>
                  <button
                    type="button"
                    onClick={cancelarEdicaoAluno}
                    disabled={salvandoEdicaoAluno}
                    className="bg-slate-200 hover:bg-slate-300 disabled:opacity-60 text-slate-700 px-4 py-2 rounded-lg text-sm font-medium transition"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Janela de "mais um horário" pro aluno já cadastrado — mesma ideia da janela de
            edição acima (fora da tabela, abre por cima de qualquer aba). Não pede e-mail
            nem senha: o uid já vem do agendamento que a coordenação clicou, então essa aula
            nova cai no MESMO login que o aluno já usa. */}
        {adicionandoHorarioPara && (
          <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
              <form onSubmit={salvarAdicaoHorario} className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                    <PlusCircle className="w-5 h-5 text-emerald-600" /> Adicionar horário
                  </h3>
                  <button
                    type="button"
                    onClick={cancelarAdicaoHorario}
                    className="text-slate-400 hover:text-slate-600 text-sm font-bold"
                  >
                    ✕
                  </button>
                </div>

                <p className="text-xs text-slate-500 -mt-2">
                  Pra <span className="font-semibold text-slate-700">{adicionandoHorarioPara.nome}</span> — esse aluno
                  continua com o mesmo login de antes; só entra uma aula a mais pra ele.
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Polo</label>
                    <select
                      value={novoHorarioForm.local}
                      onChange={(e) => setNovoHorarioForm({ ...novoHorarioForm, local: e.target.value, dia: '', horarioValue: '' })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="">Selecione...</option>
                      {LOCALIZACOES.map((polo) => (
                        <option key={polo.id} value={polo.id}>{polo.nome}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Instrumento</label>
                    <select
                      value={novoHorarioForm.instrumento}
                      onChange={(e) => setNovoHorarioForm({ ...novoHorarioForm, instrumento: e.target.value, dia: '', horarioValue: '' })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="">Selecione...</option>
                      {INSTRUMENTOS.map((inst) => (
                        <option key={inst.id} value={inst.id}>{nomeInstrumento(inst.id)}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {(() => {
                  const turmasDoPoloInstrumento = turmasCadastradas.filter(
                    (t) => t.local === novoHorarioForm.local && t.instrumento === novoHorarioForm.instrumento
                  );
                  const turmaEscolhida = turmasDoPoloInstrumento.find((t) => t.dia === novoHorarioForm.dia);
                  const horariosDaTurma = turmaEscolhida?.horarios || [];
                  return (
                    <div className="grid grid-cols-1 gap-3 pt-1">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Turma (dia)</label>
                        <select
                          value={novoHorarioForm.dia}
                          onChange={(e) => setNovoHorarioForm({ ...novoHorarioForm, dia: e.target.value, horarioValue: '' })}
                          disabled={!novoHorarioForm.local || !novoHorarioForm.instrumento}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100"
                        >
                          <option value="">Selecione a turma...</option>
                          {turmasDoPoloInstrumento.map((t) => (
                            <option key={t.id} value={t.dia}>{t.dia}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Horário</label>
                        <select
                          value={novoHorarioForm.horarioValue}
                          onChange={(e) => setNovoHorarioForm({ ...novoHorarioForm, horarioValue: e.target.value })}
                          disabled={!novoHorarioForm.dia}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100"
                        >
                          <option value="">Selecione o horário...</option>
                          {horariosDaTurma.map((h) => {
                            const idVaga = `vaga-${novoHorarioForm.local}-${novoHorarioForm.instrumento}-${novoHorarioForm.dia}-${h.value}`;
                            const ocupado = vagasOcupadas.includes(idVaga);
                            return (
                              <option key={h.value} value={h.value} disabled={ocupado}>
                                {h.label}{ocupado ? ' (ocupado)' : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>
                  );
                })()}

                {erroAdicaoHorario && (
                  <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-3 py-2">
                    {erroAdicaoHorario}
                  </div>
                )}

                <div className="flex gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={salvandoAdicaoHorario}
                    className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-4 py-2 rounded-lg text-sm font-bold transition"
                  >
                    {salvandoAdicaoHorario ? 'Salvando...' : 'Adicionar horário'}
                  </button>
                  <button
                    type="button"
                    onClick={cancelarAdicaoHorario}
                    disabled={salvandoAdicaoHorario}
                    className="bg-slate-200 hover:bg-slate-300 disabled:opacity-60 text-slate-700 px-4 py-2 rounded-lg text-sm font-medium transition"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {avaliandoAluno && (
          <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
              <div className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                    <Star className="w-5 h-5 text-emerald-600" /> Avaliações — {avaliandoAluno.nome}
                  </h3>
                  <button
                    type="button"
                    onClick={fecharAvaliacoesDoAluno}
                    className="text-slate-400 hover:text-slate-600 text-sm font-bold"
                  >
                    ✕
                  </button>
                </div>

                <div className="bg-indigo-50 border border-indigo-100 rounded-lg p-3 space-y-2">
                  <label className="block text-xs font-semibold text-indigo-700 uppercase">Gerar com IA (opcional)</label>
                  <textarea
                    value={anotacoesIA}
                    onChange={(e) => setAnotacoesIA(e.target.value)}
                    placeholder="Anote rapidinho o que o aluno fez na aula de hoje (ex: tocou G, C e D, troca ainda lenta)... ou deixe em branco pra IA sugerir uma continuação com base no histórico dele."
                    rows={2}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    disabled={gerandoComIA}
                    onClick={gerarAvaliacaoComIA}
                    className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition"
                  >
                    {gerandoComIA ? 'Gerando...' : '✨ Gerar com IA'}
                  </button>
                  <p className="text-[11px] text-indigo-500">O texto sugerido aparece no campo abaixo — revise e ajuste à vontade antes de salvar.</p>
                  {erroIA && (
                    <p className="text-[11px] text-red-600">{erroIA}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Nova avaliação</label>
                  <input
                    type="date"
                    value={novaAvaliacao.data}
                    onChange={(e) => setNovaAvaliacao({ ...novaAvaliacao, data: e.target.value })}
                    className="px-3 py-2 border border-slate-300 rounded-lg text-sm mb-2 focus:ring-2 focus:ring-emerald-500"
                  />
                  <textarea
                    value={novaAvaliacao.texto}
                    onChange={(e) => setNovaAvaliacao({ ...novaAvaliacao, texto: e.target.value })}
                    placeholder="Ex: Já toca os acordes G, C e D com troca rápida entre eles..."
                    rows={3}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    disabled={salvandoAvaliacao || !novaAvaliacao.texto.trim()}
                    onClick={() => adicionarAvaliacao(avaliandoAluno, novaAvaliacao.data, novaAvaliacao.texto)}
                    className="mt-2 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-700 px-3 py-1.5 rounded-lg text-xs font-semibold transition"
                  >
                    {salvandoAvaliacao ? 'Salvando...' : 'Adicionar avaliação'}
                  </button>

                  {(() => {
                    const avaliacoesDoAluno = avaliacoesCadastradas
                      .filter((a) => a.agendamentoId === avaliandoAluno.id)
                      .sort((a, b) => (a.data < b.data ? 1 : -1));
                    if (avaliacoesDoAluno.length === 0) return (
                      <p className="mt-3 text-xs text-slate-400">Nenhuma avaliação ainda.</p>
                    );
                    return (
                      <div className="mt-3 space-y-2 max-h-56 overflow-y-auto">
                        {avaliacoesDoAluno.map((a) => (
                          avaliacaoEmEdicao && avaliacaoEmEdicao.id === a.id ? (
                            <div key={a.id} className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-xs space-y-1.5">
                              <input
                                type="date"
                                value={avaliacaoEmEdicao.data}
                                onChange={(e) => setAvaliacaoEmEdicao({ ...avaliacaoEmEdicao, data: e.target.value })}
                                className="px-2 py-1 border border-slate-300 rounded text-xs"
                              />
                              <textarea
                                value={avaliacaoEmEdicao.texto}
                                onChange={(e) => setAvaliacaoEmEdicao({ ...avaliacaoEmEdicao, texto: e.target.value })}
                                rows={2}
                                className="w-full px-2 py-1 border border-slate-300 rounded text-xs"
                              />
                              <div className="flex gap-2 justify-end">
                                <button
                                  type="button"
                                  onClick={() => setAvaliacaoEmEdicao(null)}
                                  className="text-slate-500 hover:text-slate-700 font-semibold px-2 py-1"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  disabled={salvandoAvaliacao || !avaliacaoEmEdicao.texto.trim()}
                                  onClick={() => salvarEdicaoAvaliacao(avaliacaoEmEdicao.id, avaliacaoEmEdicao.data, avaliacaoEmEdicao.texto)}
                                  className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold px-3 py-1 rounded"
                                >
                                  {salvandoAvaliacao ? 'Salvando...' : 'Salvar'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div key={a.id} className="flex items-start justify-between gap-2 p-2 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                              <div>
                                <p className="font-semibold text-emerald-700">{formatarDataCalendario(a.data)}</p>
                                <p className="text-slate-600 whitespace-pre-wrap">{a.texto}</p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setAvaliacaoEmEdicao({ id: a.id, data: a.data, texto: a.texto })}
                                  className="text-slate-400 hover:text-emerald-600"
                                  title="Editar avaliação"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removerAvaliacao(a.id)}
                                  className="text-slate-400 hover:text-red-500 font-bold"
                                  title="Excluir avaliação"
                                >
                                  ✕
                                </button>
                              </div>
                            </div>
                          )
                        ))}
                      </div>
                    );
                  })()}
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={fecharAvaliacoesDoAluno}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg text-sm font-semibold transition"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {abaAtiva === 'pauta' && (
          <div className="space-y-6 bg-white p-6 rounded-xl shadow-sm border border-slate-200">
            <div>
              <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                <CheckSquare className="w-6 h-6 text-emerald-600" /> Pauta de Chamada de Alunos
              </h2>
              <p className="text-xs text-slate-500">
                Escolha a data da aula — o calendário é gerado sozinho a partir da data de início das aulas de cada
                polo (aba Horários) — e marque quem esteve presente, separado por polo e por turma. Depois de 15
                minutos do horário da aula de hoje, quem ainda não foi marcado vira "Falta" automaticamente — dá pra
                corrigir pra Presente ou adicionar uma justificativa à falta a qualquer momento.
              </p>
            </div>

            {agendamentos.length > 0 && (
              <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Filtrar por Polo</label>
                <select
                  value={filtroLocalPauta}
                  onChange={(e) => setFiltroLocalPauta(e.target.value)}
                  className="w-full sm:w-72 px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="todos">Todos os Polos</option>
                  {LOCALIZACOES.map(l => (
                    <option key={l.id} value={l.id}>{l.nome}</option>
                  ))}
                </select>
              </div>
            )}

            {agendamentos.length > 0 && (
              <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Filtrar por Instrumento</label>
                <select
                  value={filtroInstrumentoPauta}
                  onChange={(e) => setFiltroInstrumentoPauta(e.target.value)}
                  className="w-full sm:w-72 px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="todos">Todos os Instrumentos</option>
                  {INSTRUMENTOS.map(inst => (
                    <option key={inst.id} value={inst.id}>{inst.nome}</option>
                  ))}
                </select>
              </div>
            )}

            {agendamentos.length === 0 ? (
              <div className="text-center py-12 text-slate-400">Nenhum aluno cadastrado ainda.</div>
            ) : (
              <div className="space-y-8">
                {[
                  ...LOCALIZACOES,
                  // Cobre um agendamento cujo polo foi removido/renomeado e não bate com
                  // nenhum id de LOCALIZACOES — assim ele não desaparece da pauta, só cai
                  // num grupo "Outros" no final.
                  { id: '__outros__', nome: 'Outros' }
                ].filter((polo) => filtroLocalPauta === 'todos' || polo.id === filtroLocalPauta).map((polo) => {
                  const alunosDoPolo = agendamentos.filter((item) => (
                    polo.id === '__outros__'
                      ? !LOCALIZACOES.some((l) => l.id === item.local)
                      : item.local === polo.id
                  )).filter((item) => filtroInstrumentoPauta === 'todos' || item.instrumento === filtroInstrumentoPauta).sort((a, b) => (
                    (a.horario || a.horarioLabel || '').localeCompare(b.horario || b.horarioLabel || '')
                  ) || (a.nome || '').localeCompare(b.nome || ''));
                  if (alunosDoPolo.length === 0) return null;

                  // Agrupa os alunos do polo por turma (instrumento + dia) — o mesmo
                  // agrupamento que já existe na grade de horários, só que a partir do
                  // que ficou salvo no cadastro de cada aluno.
                  const turmasDoGrupo = new Map();
                  // Com filtro de instrumento escolhido, junta todos os alunos desse instrumento
                  // na mesma lista, mesmo que tenham dias diferentes ("*" = todos os dias).
                  alunosDoPolo.forEach((item) => {
                    const chaveTurma = filtroInstrumentoPauta !== 'todos'
                      ? `${item.instrumento}|*`
                      : `${item.instrumento}|${diaDoAgendamento(item) || 'sem-dia'}`;
                    if (!turmasDoGrupo.has(chaveTurma)) turmasDoGrupo.set(chaveTurma, []);
                    turmasDoGrupo.get(chaveTurma).push(item);
                  });

                  return (
                    <div key={polo.id}>
                      <h3 className="text-sm font-bold text-emerald-800 uppercase tracking-wide flex items-center gap-2 mb-2 pb-2 border-b border-emerald-100">
                        <MapPin className="w-4 h-4" /> {polo.nome}
                        <span className="text-xs font-medium text-slate-400 normal-case">
                          ({alunosDoPolo.length} {alunosDoPolo.length === 1 ? 'aluno' : 'alunos'})
                        </span>
                      </h3>

                      {!polo.dataInicioAulas && !aulasExtras.some((e) => e.local === polo.id) ? (
                        <div className="bg-amber-50 border border-amber-200 text-amber-700 text-xs rounded-lg p-3">
                          {polo.id === '__outros__'
                            ? 'Esses alunos não estão com um polo válido no cadastro — corrija o polo deles na aba Gestão pra aparecer o calendário de datas aqui.'
                            : <>Defina a <strong>data de início das aulas</strong> desse polo na aba Horários pra gerar o calendário de datas aqui.</>}
                        </div>
                      ) : (
                        <div className="space-y-5">
                          {Array.from(turmasDoGrupo.entries()).map(([chaveTurma, alunosDaTurma]) => {
                            const [instrumentoTurma, diaTurma] = chaveTurma.split('|');
                            const modoInstrumento = diaTurma === '*';
                            const diasDaTurma = modoInstrumento
                              ? [...new Set(alunosDaTurma.map((i) => diaDoAgendamento(i) || 'sem-dia'))]
                              : [diaTurma];
                            const datasPorDia = new Map(diasDaTurma.map((d) => [d, gerarDatasDaTurma({ dia: d }, polo.dataInicioAulas)]));
                            const extrasDaTurma = aulasExtras
                              .filter((e) => e.local === polo.id && e.instrumento === instrumentoTurma)
                              .map((e) => e.data);
                            const datas = [...new Set([...diasDaTurma.flatMap((d) => datasPorDia.get(d)), ...extrasDaTurma])].sort();
                            const chaveEstado = `${polo.id}|${chaveTurma}`;
                            const hojeIso = paraISO(new Date());
                            const dataEscolhida = datasSelecionadasPauta[chaveEstado]
                              || datas.find((d) => d >= hojeIso)
                              || datas[datas.length - 1]
                              || '';

                            return (
                              <div key={chaveTurma} className="border border-slate-200 rounded-lg p-4">
                                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                                  <div>
                                    <p className="text-sm font-bold text-slate-700 capitalize">
                                      {instrumentoTurma} — {modoInstrumento ? 'todos os dias' : (diaTurma !== 'sem-dia' ? diaTurma : 'Horário não definido')}
                                    </p>
                                    <p className="text-xs text-slate-400">
                                      {alunosDaTurma.length} {alunosDaTurma.length === 1 ? 'aluno' : 'alunos'}
                                      {modoInstrumento && diasDaTurma.filter((d) => d !== 'sem-dia').length > 0 && (
                                        <> · {diasDaTurma.filter((d) => d !== 'sem-dia').join(', ')}</>
                                      )}
                                    </p>
                                  </div>
                                  {datas.length > 0 ? (
                                    <div>
                                      <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">Data da aula</label>
                                      <select
                                        value={dataEscolhida}
                                        onChange={(e) => setDatasSelecionadasPauta({ ...datasSelecionadasPauta, [chaveEstado]: e.target.value })}
                                        className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                                      >
                                        {datas.map((d) => (
                                          <option key={d} value={d}>{formatarDataCalendario(d)}</option>
                                        ))}
                                      </select>
                                    </div>
                                  ) : (
                                    <p className="text-xs text-slate-400 italic max-w-xs text-right">
                                      Não consegui reconhecer o dia da semana dessa turma ("{diaTurma}") — confira o texto do horário na aba Horários.
                                    </p>
                                  )}
                                </div>

                                {souAdmin && (
                                  <div className="flex flex-wrap items-end gap-2 mb-3">
                                    <div>
                                      <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">Aula em outra data</label>
                                      <input
                                        type="date"
                                        value={novaAulaExtra[chaveEstado] || ''}
                                        onChange={(e) => setNovaAulaExtra({ ...novaAulaExtra, [chaveEstado]: e.target.value })}
                                        className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                                      />
                                    </div>
                                    <button
                                      type="button"
                                      disabled={!novaAulaExtra[chaveEstado]}
                                      onClick={async () => {
                                        await adicionarAulaExtra(polo.id, instrumentoTurma, novaAulaExtra[chaveEstado]);
                                        setNovaAulaExtra({ ...novaAulaExtra, [chaveEstado]: '' });
                                        setDatasSelecionadasPauta({ ...datasSelecionadasPauta, [chaveEstado]: novaAulaExtra[chaveEstado] });
                                      }}
                                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 transition"
                                    >
                                      Adicionar data
                                    </button>
                                    {(() => {
                                      const extraSelecionada = aulasExtras.find((e) => e.local === polo.id && e.instrumento === instrumentoTurma && e.data === dataEscolhida);
                                      return extraSelecionada ? (
                                        <button
                                          type="button"
                                          onClick={() => removerAulaExtra(extraSelecionada.id)}
                                          className="px-3 py-1.5 rounded-lg text-xs font-bold text-red-700 border border-red-200 hover:bg-red-50 transition"
                                        >
                                          Remover esta data extra
                                        </button>
                                      ) : null;
                                    })()}
                                  </div>
                                )}

                                {dataEscolhida && (
                                  <div className="rounded-lg border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                                    <div className="hidden sm:flex items-center justify-between bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 uppercase">
                                      <span>Aluno</span>
                                      <span>Presença em {formatarDataCalendario(dataEscolhida)}</span>
                                    </div>
                                    {alunosDaTurma.map((item) => {
                                      const registro = presencaNaData(item.id, dataEscolhida);
                                      const presente = !!registro?.presente;
                                      const falta = !!registro && !registro.presente;
                                      const caixaAberta = faltaEmEdicao?.agendamentoId === item.id && faltaEmEdicao?.dataIso === dataEscolhida;
                                      const situacao = presente ? 'Presente' : falta ? 'Falta' : 'Ainda não marcado';
                                      const temAulaNaData = !modoInstrumento || (datasPorDia.get(diaDoAgendamento(item) || 'sem-dia') || []).includes(dataEscolhida) || aulasExtras.some((e) => e.local === polo.id && e.instrumento === item.instrumento && e.data === dataEscolhida);
                                      const diaHorario = `${diaDoAgendamento(item) || 'Dia não definido'} · ${item.horarioLabel || item.horario || 'horário a combinar'}`;
                                      if (!temAulaNaData) {
                                        return (
                                          <div key={item.id} className="px-3 py-2.5 bg-slate-50/60">
                                            <p className="font-bold text-slate-400 text-sm truncate">{item.nome}</p>
                                            <p className="text-[11px] text-slate-400">{diaHorario} · sem aula nesta data</p>
                                          </div>
                                        );
                                      }
                                      return (
                                        <div key={item.id} className="px-3 py-2.5 hover:bg-slate-50 transition">
                                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                            <div className="min-w-0">
                                              <p className="font-bold text-slate-800 text-sm truncate">{item.nome}</p>
                                              {modoInstrumento && <p className="text-[11px] text-slate-500">{diaHorario}</p>}
                                              <p className={`text-[11px] ${presente ? 'text-emerald-700 font-semibold' : falta ? 'text-red-600 font-semibold' : 'text-slate-400'}`}>
                                                {situacao}
                                                {falta && registro?.automatico && <span className="text-amber-600"> · automático (15 min sem chamada)</span>}
                                                {falta && registro?.justificativa && <span className="italic text-slate-500"> · "{registro.justificativa}"</span>}
                                              </p>
                                            </div>

                                            {!caixaAberta && (
                                              <div className="flex items-center gap-1.5 shrink-0">
                                                <div className="inline-flex rounded-lg overflow-hidden border border-slate-200">
                                                  <button
                                                    type="button"
                                                    onClick={() => marcarPresencaData(item, dataEscolhida)}
                                                    className={`px-3 py-1.5 text-xs font-bold transition inline-flex items-center gap-1.5 ${presente ? 'bg-emerald-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}
                                                  >
                                                    <CheckSquare className="w-3.5 h-3.5" /> Presente
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => setFaltaEmEdicao({ agendamentoId: item.id, dataIso: dataEscolhida, justificativa: registro?.justificativa || '' })}
                                                    className={`px-3 py-1.5 text-xs font-bold transition inline-flex items-center gap-1.5 border-l border-slate-200 ${falta ? 'bg-red-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}
                                                  >
                                                    <Square className="w-3.5 h-3.5" /> Falta
                                                  </button>
                                                </div>
                                                {registro && (
                                                  <button
                                                    type="button"
                                                    onClick={() => removerPresencaData(item.id, dataEscolhida)}
                                                    title="Remover marcação (volta pro estado não marcado)"
                                                    className="text-slate-400 hover:text-red-500 p-1.5 rounded-lg hover:bg-red-50 transition"
                                                  >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                  </button>
                                                )}
                                              </div>
                                            )}
                                          </div>

                                          {caixaAberta && (
                                            <div className="mt-2 flex flex-col gap-1.5 max-w-sm">
                                              <textarea
                                                value={faltaEmEdicao.justificativa}
                                                onChange={(e) => setFaltaEmEdicao({ ...faltaEmEdicao, justificativa: e.target.value })}
                                                placeholder="Justificativa (opcional)"
                                                rows={2}
                                                className="w-full px-2 py-1 border border-slate-300 rounded text-xs"
                                              />
                                              <div className="flex gap-2 justify-end">
                                                <button
                                                  type="button"
                                                  onClick={() => setFaltaEmEdicao(null)}
                                                  className="text-slate-500 hover:text-slate-700 text-xs font-semibold px-2 py-1"
                                                >
                                                  Cancelar
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => { marcarFaltaData(item, dataEscolhida, faltaEmEdicao.justificativa, false); setFaltaEmEdicao(null); }}
                                                  className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-3 py-1 rounded"
                                                >
                                                  Confirmar falta
                                                </button>
                                              </div>
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {abaAtiva === 'avaliacoes' && (
          <div className="space-y-4 bg-white p-6 rounded-xl shadow-sm border border-slate-200">
            <div>
              <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                <Star className="w-6 h-6 text-emerald-600" /> Avaliações de Desempenho
              </h2>
              <p className="text-xs text-slate-500 mt-1">Escolha o polo, depois clique no aluno pra ver ou adicionar uma avaliação.</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Filtrar por Polo</label>
              <select
                value={poloAvaliacoesFiltro}
                onChange={(e) => setPoloAvaliacoesFiltro(e.target.value)}
                className="w-full sm:w-72 px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
              >
                <option value="todos">Todos os Polos</option>
                {LOCALIZACOES.map(l => (
                  <option key={l.id} value={l.id}>{l.nome}</option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase bg-slate-50">
                    <th className="p-3">Aluno</th>
                    <th className="p-3">Polo / Instrumento</th>
                    <th className="p-3">Horário</th>
                    <th className="p-3 text-right">Avaliações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {agendamentos
                    .filter(item => poloAvaliacoesFiltro === 'todos' || item.local === poloAvaliacoesFiltro)
                    .sort((a, b) =>
                      (a.horario || '').localeCompare(b.horario || '') ||
                      (a.dia || '').localeCompare(b.dia || '') ||
                      (a.nome || '').localeCompare(b.nome || '')
                    )
                    .map((item) => {
                      const qtdAvaliacoes = avaliacoesCadastradas.filter(a => a.agendamentoId === item.id).length;
                      return (
                        <tr key={item.id} className="hover:bg-slate-50 transition">
                          <td className="p-3">
                            <div className="font-bold text-slate-800">{item.nome}</div>
                          </td>
                          <td className="p-3">
                            <div className="text-xs font-semibold uppercase text-emerald-700">
                              {LOCALIZACOES.find(l => l.id === item.local)?.nome}
                            </div>
                            <div className="text-xs capitalize text-slate-500">{item.instrumento}</div>
                          </td>
                          <td className="p-3 text-xs text-slate-600">
                            {formatarHorario({ ...item, dia: diaDoAgendamento(item) })}
                          </td>
                          <td className="p-3 text-right">
                            <button
                              onClick={() => abrirAvaliacoesDoAluno(item)}
                              className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1"
                            >
                              <Star className="w-3.5 h-3.5" /> Ver avaliações{qtdAvaliacoes > 0 ? ` (${qtdAvaliacoes})` : ''}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {abaAtiva === 'pagamentos' && (
          <div className="space-y-6 bg-white p-6 rounded-xl shadow-sm border border-slate-200">
            <div>
              <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                <DollarSign className="w-6 h-6 text-emerald-600" /> Gerenciador de Pagamentos
              </h2>
              <p className="text-xs text-slate-500">Controle o tipo de cobrança (pacote/individual), forma de pagamento e status de cada aluno.</p>
            </div>

            <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Filtrar por Polo</label>
                <select
                  value={filtroLocalPagamentos}
                  onChange={(e) => setFiltroLocalPagamentos(e.target.value)}
                  className="w-full sm:w-72 px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="todos">Todos os Polos</option>
                  {LOCALIZACOES.map(l => (
                    <option key={l.id} value={l.id}>{l.nome}</option>
                  ))}
                </select>
              </div>

              {filtroLocalPagamentos !== 'todos' && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                  <span className="text-xs font-semibold text-slate-600">Marcar todo mundo desse polo como:</span>
                  <button
                    onClick={() => definirTipoPagamentoPorPolo(filtroLocalPagamentos, 'pacote')}
                    className="bg-emerald-100 hover:bg-emerald-200 text-emerald-800 px-3 py-1.5 rounded-lg text-xs font-semibold transition"
                  >
                    Pacote
                  </button>
                  <button
                    onClick={() => definirTipoPagamentoPorPolo(filtroLocalPagamentos, 'individual')}
                    className="bg-amber-100 hover:bg-amber-200 text-amber-800 px-3 py-1.5 rounded-lg text-xs font-semibold transition"
                  >
                    Individual
                  </button>
                  <span className="text-xs text-slate-400">(depois é só ajustar exceção por exceção em cada card abaixo)</span>
                </div>
              )}
            </div>

            {(() => {
              // Card único por polo/igreja: lista os nomes dos alunos daquele pacote
              // (só nome + instrumento, sem os campos de cada um — pagamento em pacote é
              // combinado uma vez só pra igreja inteira) e, logo abaixo, os mesmos campos
              // de forma/data/valor/status que já existem na aba Igrejas — editar aqui
              // reflete lá e vice-versa, é o mesmo registro.
              const pacoteFiltrados = agendamentosComChamada.filter(item => (
                (filtroLocalPagamentos === 'todos' || item.local === filtroLocalPagamentos)
                && (item.tipoPagamento || 'pacote') !== 'individual'
              ));
              if (pacoteFiltrados.length === 0) return null;

              return (
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-emerald-800 uppercase tracking-wide">Alunos em Pacote</h3>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {[...LOCALIZACOES, { id: '__outros__', nome: 'Outros' }].map((polo) => {
                      const doPolo = pacoteFiltrados.filter((item) => (
                        polo.id === '__outros__'
                          ? !LOCALIZACOES.some((l) => l.id === item.local)
                          : item.local === polo.id
                      ));
                      if (doPolo.length === 0) return null;

                      const igrejaDoPolo = igrejasCadastradas.find((i) => i.poloId === polo.id);
                      const valorPacote = igrejaDoPolo?.valorCombinado != null && igrejaDoPolo.valorCombinado !== ''
                        ? igrejaDoPolo.valorCombinado
                        : (VALOR_PACOTE_POR_POLO[polo.id] ?? VALOR_PACOTE_PADRAO_OUTROS);

                      return (
                        <div key={polo.id} className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col gap-3">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="font-bold text-slate-800 text-sm flex items-center gap-1.5 truncate">
                                <MapPin className="w-4 h-4 text-emerald-600 shrink-0" /> <span className="truncate">{polo.nome}</span>
                              </h4>
                              <span className="text-xs font-medium text-slate-400 whitespace-nowrap shrink-0">
                                {doPolo.length} {doPolo.length === 1 ? 'aluno' : 'alunos'}
                              </span>
                            </div>
                            {igrejaDoPolo?.nome && (
                              <p className="text-xs text-slate-500 mt-0.5 uppercase">{igrejaDoPolo.nome}</p>
                            )}
                          </div>

                          <ul className="space-y-1">
                            {doPolo.map((item) => (
                              <li
                                key={item.id}
                                className="flex items-center justify-between gap-2 text-xs text-slate-700 bg-white border border-slate-200 rounded-lg px-2.5 py-1"
                              >
                                <div className="min-w-0 truncate">
                                  <span className="truncate">{item.nome}</span>
                                  <span className="text-[10px] text-slate-400 capitalize ml-1">({item.instrumento})</span>
                                </div>
                                {/* Volta a aparecer também do lado "Individual" (era só nesse
                                    outro grupo antes) — sem isso não tinha como tirar um
                                    aluno específico do pacote sem editar direto no Firestore. */}
                                <select
                                  value={item.tipoPagamento || 'pacote'}
                                  onChange={(e) => alterarTipoPagamento(item.id, e.target.value)}
                                  title="Tipo de pagamento desse aluno"
                                  className="shrink-0 px-1.5 py-1 border border-slate-300 rounded text-[10px] bg-white focus:ring-2 focus:ring-emerald-500"
                                >
                                  <option value="pacote">Pacote</option>
                                  <option value="individual">Individual</option>
                                </select>
                              </li>
                            ))}
                          </ul>

                          {igrejaDoPolo ? (
                            <>
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Forma</label>
                                  <select
                                    value={igrejaDoPolo.formaPagamento || 'pix'}
                                    onChange={(e) => alterarFormaPagamentoIgreja(igrejaDoPolo.id, e.target.value)}
                                    className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                                  >
                                    <option value="pix">Pix</option>
                                    <option value="dinheiro">Dinheiro</option>
                                    <option value="outro">Outro</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Data do pagamento</label>
                                  <input
                                    type="date"
                                    value={igrejaDoPolo.dataPagamento || ''}
                                    onChange={(e) => alterarDataPagamentoIgreja(igrejaDoPolo.id, e.target.value)}
                                    className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                                  />
                                </div>
                              </div>

                              <p className="text-[10px] text-slate-500">
                                {igrejaDoPolo.pago ? 'Próximo vencimento' : 'Vencimento'}:{' '}
                                <span className="font-bold text-slate-700">
                                  {proximoVencimentoIgreja(igrejaDoPolo)
                                    ? paraDataLocal(proximoVencimentoIgreja(igrejaDoPolo)).toLocaleDateString('pt-BR')
                                    : 'defina a "Data de início das aulas" desse polo na aba Horários'}
                                </span>
                              </p>

                              <div>
                                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Valor combinado (R$)</label>
                                <div className="flex items-center gap-2">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={igrejaDoPolo.valorCombinado ?? ''}
                                    onChange={(e) => alterarValorCombinadoIgreja(igrejaDoPolo.id, e.target.value)}
                                    placeholder="0,00"
                                    className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => alterarValorCombinadoIgreja(igrejaDoPolo.id, String(VALOR_PACOTE_POR_POLO[polo.id] ?? VALOR_PACOTE_PADRAO_OUTROS))}
                                    className="shrink-0 text-[10px] font-semibold text-emerald-700 hover:text-emerald-900 underline whitespace-nowrap"
                                  >
                                    usar sugestão
                                  </button>
                                </div>
                              </div>

                              {REGRAS_COBRANCA[polo.id] ? (
                                <CobrancasDoAluno
                                  lista={cobrancasPorChamada.filter((c) => c.poloId === polo.id)}
                                  onAlternar={alternarCobrancaPaga}
                                />
                              ) : (<>
                              {numParcelasDoPolo(polo.id) > 1 ? (
                                // Pacote dividido em parcelas (ex: Água Limpa, 2x) — cada
                                // parcela tem seu próprio valor/data/status, independente das
                                // outras (ver PARCELAS_POR_POLO e o relatório Financeiro).
                                <div className="pt-3 border-t border-slate-200 space-y-2">
                                  {Array.from({ length: numParcelasDoPolo(polo.id) }, (_, i) => i + 1).map((n) => {
                                    // O campo de valor começa VAZIO de propósito (não pré-preenchido com a
                                    // sugestão) — você só registra o valor de verdade no dia que a parcela
                                    // cair, em vez de correr o risco de deixar passar um valor "cheio" que
                                    // nem foi confirmado ainda.
                                    const valorSugeridoParcela = (Number(igrejaDoPolo.valorCombinado) || 0) / numParcelasDoPolo(polo.id);
                                    const pagoParcela = !!igrejaDoPolo[`parcela${n}Pago`];
                                    return (
                                      <div key={n} className="bg-white border border-slate-200 rounded-lg p-2 space-y-1.5">
                                        <div className="flex items-center justify-between">
                                          <span className="text-[11px] font-bold text-slate-600">Parcela {n}/{numParcelasDoPolo(polo.id)}</span>
                                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${pagoParcela ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                                            {pagoParcela ? 'PAGO ✓' : 'PENDENTE ✕'}
                                          </span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-1.5">
                                          <div>
                                            <input
                                              type="number"
                                              step="0.01"
                                              min="0"
                                              value={igrejaDoPolo[`parcela${n}Valor`] ?? ''}
                                              onChange={(e) => alterarValorParcelaIgreja(igrejaDoPolo.id, n, e.target.value)}
                                              placeholder={`Sugestão: ${formatarBRL(valorSugeridoParcela)}`}
                                              className="w-full px-2 py-1 border border-slate-300 rounded-lg text-[11px] bg-white focus:ring-2 focus:ring-emerald-500"
                                            />
                                            <button
                                              type="button"
                                              onClick={() => alterarValorParcelaIgreja(igrejaDoPolo.id, n, String(valorSugeridoParcela))}
                                              className="mt-0.5 text-[9px] font-semibold text-emerald-700 hover:text-emerald-900 underline"
                                            >
                                              usar sugestão
                                            </button>
                                          </div>
                                          <input
                                            type="date"
                                            value={igrejaDoPolo[`parcela${n}DataPagamento`] || ''}
                                            onChange={(e) => alterarDataPagamentoParcelaIgreja(igrejaDoPolo.id, n, e.target.value)}
                                            className="w-full px-2 py-1 border border-slate-300 rounded-lg text-[11px] bg-white focus:ring-2 focus:ring-emerald-500"
                                          />
                                        </div>
                                        <button
                                          onClick={() => alternarPagamentoParcelaIgreja(igrejaDoPolo.id, n, pagoParcela)}
                                          className={`w-full px-2 py-1 rounded-lg text-[11px] font-bold transition ${pagoParcela ? 'bg-amber-600 hover:bg-amber-700 text-white' : 'bg-green-600 hover:bg-green-700 text-white'}`}
                                        >
                                          {pagoParcela ? 'Marcar Pendente' : 'Marcar como Pago'}
                                        </button>
                                      </div>
                                    );
                                  })}
                                  <p className="text-[10px] text-slate-400 italic">
                                    O Pix/recibo abaixo (se usado) é sempre pelo valor combinado total — o controle de cada parcela é só pra acompanhamento aqui no sistema.
                                  </p>
                                </div>
                              ) : (
                                <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                                  <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${igrejaDoPolo.pago ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                                    {igrejaDoPolo.pago ? 'PAGO ✓' : 'PENDENTE ✕'}
                                  </span>
                                  <button
                                    onClick={() => alternarPagamentoIgreja(igrejaDoPolo.id, igrejaDoPolo.pago)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${igrejaDoPolo.pago ? 'bg-amber-600 hover:bg-amber-700 text-white' : 'bg-green-600 hover:bg-green-700 text-white'}`}
                                  >
                                    {igrejaDoPolo.pago ? 'Marcar Pendente' : 'Marcar como Pago'}
                                  </button>
                                </div>
                              )}</>)}

                              {igrejaDoPolo.dataPagamento && (
                                <button
                                  onClick={() => abrirReciboIgreja(igrejaDoPolo)}
                                  className="w-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5"
                                >
                                  <Printer className="w-3.5 h-3.5" /> Gerar Recibo
                                </button>
                              )}
                            </>
                          ) : (
                            <div className="pt-3 border-t border-slate-200">
                              <p className="text-[11px] text-slate-400 italic mb-2">
                                Ainda sem cobrança ativada nesse polo (valor sugerido: {formatarBRL(valorPacote)}).
                              </p>
                              <button
                                type="button"
                                onClick={() => criarRegistroPacotePolo(polo)}
                                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition"
                              >
                                Ativar pagamento desse polo
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {(() => {
              const individuaisFiltrados = agendamentosComChamada.filter(item => (
                (filtroLocalPagamentos === 'todos' || item.local === filtroLocalPagamentos)
                && (item.tipoPagamento || 'pacote') === 'individual'
              ));
              if (individuaisFiltrados.length === 0) return null;
              return (
                <h3 className="text-sm font-bold text-emerald-800 uppercase tracking-wide">Alunos Individuais</h3>
              );
            })()}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {agendamentos
                .filter(item => (filtroLocalPagamentos === 'todos' || item.local === filtroLocalPagamentos) && (item.tipoPagamento || 'pacote') === 'individual')
                .map((item) => renderCardPagamento(item))}
            </div>
          </div>
        )}

        {abaAtiva === 'certificados' && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 print:hidden">
              <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2 mb-2">
                <Award className="w-6 h-6 text-emerald-600" /> Emissão de Certificados de Conclusão
              </h2>
              <p className="text-xs text-slate-500 mb-6">Selecione o aluno e o instrumento para gerar o certificado oficial do projeto.</p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Selecionar Aluno</label>
                  <select 
                    value={alunoCertificado}
                    onChange={(e) => setAlunoCertificado(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">-- Escolha um Aluno --</option>
                    {agendamentos.map((item) => (
                      <option key={item.id} value={item.nome}>{item.nome} ({item.instrumento})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Instrumento / Curso</label>
                  <select 
                    value={instrumentoCertificado}
                    onChange={(e) => setInstrumentoCertificado(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="Violão">Violão</option>
                    <option value="Bateria">Bateria</option>
                    <option value="Banda">Banda</option>
                    <option value="Musicalização">Musicalização Geral</option>
                  </select>
                </div>

                <div>
                  <button 
                    onClick={() => {
                      if (!alunoCertificado) {
                        alert('Por favor, selecione um aluno primeiro.');
                        return;
                      }
                      setEmitirCertificado(true);
                    }}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-2 rounded-lg text-sm transition shadow-sm flex items-center justify-center gap-2"
                  >
                    <Award className="w-4 h-4" /> Gerar Certificado
                  </button>
                </div>
              </div>
            </div>

            {emitirCertificado && alunoCertificado && (
              <>
                {/* Botão fora do cartão do certificado, de propósito — assim ele nunca aparece
                    dentro da área impressa/exportada (mesmo ajuste feito no cartão do recibo). */}
                <div className="max-w-4xl mx-auto flex justify-end print:hidden">
                  <button
                    onClick={() => window.print()}
                    className="bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 shadow transition"
                  >
                    <Printer className="w-4 h-4" /> Imprimir / Salvar PDF
                  </button>
                </div>

              <div className="bg-white border-8 border-double border-emerald-800 p-8 sm:p-12 rounded-2xl shadow-xl max-w-4xl mx-auto text-center relative overflow-hidden print:shadow-none print:border-8">
                {/* Marca d'água — logo bem clarinha atrás do conteúdo, some das telas de edição, mas fica na impressão/PDF */}
                <img
                  src="/logo-acordes-de-davi.svg"
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 m-auto w-1/2 max-w-sm opacity-[0.16] pointer-events-none select-none"
                />

                <div className="relative z-10">
                  <div className="mb-6">
                    <img src="/logo-acordes-de-davi.svg" alt="Logo Acordes de Davi" className="w-16 h-16 mx-auto mb-2" />
                    <h1 className="text-2xl sm:text-3xl font-serif font-bold text-emerald-900 uppercase tracking-widest">Projeto Acordes de Davi</h1>
                    <p className="text-xs uppercase tracking-widest text-emerald-600 font-semibold mt-1">A Música Transforma Vidas</p>
                  </div>

                  <div className="my-8">
                    <h2 className="text-4xl sm:text-5xl font-serif font-bold text-slate-800 tracking-wide mb-4">Certificado de Conclusão</h2>
                    <p className="text-sm text-slate-600 uppercase tracking-wider mb-6">Certificamos para os devidos fins que</p>

                    <p className="text-3xl sm:text-4xl font-bold text-emerald-900 border-b-2 border-emerald-600 pb-2 inline-block px-8 font-serif">
                      {alunoCertificado}
                    </p>

                    <p className="text-sm text-slate-700 mt-6 max-w-2xl mx-auto leading-relaxed">
                      concluiu com êxito o treinamento prático e teórico no curso de <strong className="text-emerald-900">{instrumentoCertificado}</strong>, ministrado pelo Projeto Acordes de Davi, demonstrando dedicação e aproveitamento exemplar.
                    </p>
                  </div>

                  <div className="mt-12 pt-8 border-t border-slate-300 flex flex-col sm:flex-row justify-between items-center text-xs text-slate-600 gap-6">
                    <div>
                      <p className="font-bold text-slate-800">1 Samuel 16:23</p>
                      <p className="italic">"A música alivia a alma e traz paz ao coração."</p>
                    </div>
                    <div className="text-center sm:text-right">
                      <div className="border-b border-slate-400 w-48 mb-1 mx-auto sm:mx-0"></div>
                      <p className="font-bold text-slate-800">Coordenação do Projeto</p>
                      <p className="text-slate-500">Data de Emissão: {new Date().toLocaleDateString('pt-BR')}</p>
                    </div>
                  </div>
                </div>
              </div>
              </>
            )}
          </div>
        )}

        {abaAtiva === 'horarios' && (
          <div className="space-y-6 max-w-4xl mx-auto">
            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                    <MapPin className="w-6 h-6 text-emerald-600" /> Polos de Ensino
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">Crie, renomeie ou remova os polos que aparecem pros alunos escolherem.</p>
                </div>
                <button
                  onClick={restaurarPolosPadrao}
                  className="text-xs font-semibold text-emerald-700 border border-emerald-200 px-3 py-2 rounded-lg hover:bg-emerald-50 transition shrink-0"
                >
                  Restaurar polos padrão
                </button>
              </div>

              {erroPolo && (
                <div className="mb-4 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{erroPolo}</span>
                </div>
              )}

              <form onSubmit={adicionarPolo} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end bg-slate-50 p-4 rounded-lg border border-slate-200 mb-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Nome do Polo</label>
                  <input
                    type="text"
                    value={novoPolo.nome}
                    onChange={(e) => setNovoPolo({ ...novoPolo, nome: e.target.value })}
                    placeholder="Ex: Praia Bonita"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Descrição (opcional)</label>
                  <input
                    type="text"
                    value={novoPolo.descricao}
                    onChange={(e) => setNovoPolo({ ...novoPolo, descricao: e.target.value })}
                    placeholder="Ex: Aulas de violão às quartas, à tarde"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Início das aulas</label>
                  <input
                    type="date"
                    value={novoPolo.dataInicioAulas}
                    onChange={(e) => setNovoPolo({ ...novoPolo, dataInicioAulas: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <button
                    type="submit"
                    disabled={salvandoPolo}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition shadow-sm disabled:opacity-60"
                  >
                    {salvandoPolo ? 'Salvando...' : 'Adicionar Polo'}
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                {LOCALIZACOES.map((polo) => (
                  <div key={polo.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    {editandoPolo?.id === polo.id ? (
                      <form onSubmit={salvarEdicaoPolo} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                        <input
                          type="text"
                          value={editandoPolo.nome}
                          onChange={(e) => setEditandoPolo({ ...editandoPolo, nome: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                        />
                        <input
                          type="text"
                          value={editandoPolo.descricao}
                          onChange={(e) => setEditandoPolo({ ...editandoPolo, descricao: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                        />
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">Início das aulas</label>
                          <input
                            type="date"
                            value={editandoPolo.dataInicioAulas}
                            onChange={(e) => setEditandoPolo({ ...editandoPolo, dataInicioAulas: e.target.value })}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                        <div className="flex gap-2">
                          <button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 rounded-lg text-xs font-semibold transition">Salvar</button>
                          <button type="button" onClick={cancelarEdicaoPolo} className="bg-slate-200 hover:bg-slate-300 text-slate-700 px-3 py-2 rounded-lg text-xs font-semibold transition">Cancelar</button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-slate-800">{polo.nome}</p>
                          <p className="text-xs text-slate-500">{polo.descricao || 'Sem descrição'}</p>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {turmasCadastradas.filter(t => t.local === polo.id).length} turma(s) cadastrada(s)
                            {' · '}
                            {polo.dataInicioAulas
                              ? `Aulas a partir de ${new Date(`${polo.dataInicioAulas}T00:00:00`).toLocaleDateString('pt-BR')}`
                              : 'Data de início das aulas não definida (necessária pra Pauta por data)'}
                          </p>
                        </div>
                        <div className="flex gap-2 shrink-0">
                          <button
                            onClick={() => iniciarEdicaoPolo(polo)}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-medium transition"
                          >
                            Editar
                          </button>
                          <button
                            onClick={() => removerPolo(polo)}
                            className="bg-red-50 hover:bg-red-100 text-red-600 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Remover
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                {LOCALIZACOES.length === 0 && (
                  <div className="text-center py-8 bg-slate-50 rounded-lg border border-dashed border-slate-300">
                    <MapPin className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                    <p className="text-slate-500 font-medium text-sm">Nenhum polo cadastrado ainda.</p>
                    <p className="text-xs text-slate-400 mt-1">Clique em "Restaurar polos padrão" ou crie o primeiro polo no formulário acima.</p>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                    <Clock className="w-6 h-6 text-emerald-600" /> Grade de Horários
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">Só você cria, edita ou remove turmas aqui. Os alunos só escolhem entre o que já está cadastrado.</p>
                </div>
                <button
                  onClick={restaurarGradePadrao}
                  className="text-xs font-semibold text-emerald-700 border border-emerald-200 px-3 py-2 rounded-lg hover:bg-emerald-50 transition shrink-0"
                >
                  Restaurar grade padrão
                </button>
              </div>

              {erroTurma && (
                <div className="mb-4 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{erroTurma}</span>
                </div>
              )}
              {avisoTurma && (
                <div className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-700 p-3 rounded-lg text-xs flex items-center gap-2">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>{avisoTurma}</span>
                </div>
              )}

              <form onSubmit={adicionarTurma} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end bg-slate-50 p-4 rounded-lg border border-slate-200">
                <div className="lg:col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Polo</label>
                  <select
                    value={novaTurma.local}
                    onChange={(e) => setNovaTurma({ ...novaTurma, local: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                  >
                    {LOCALIZACOES.map(l => <option key={l.id} value={l.id}>{l.nome}</option>)}
                  </select>
                </div>
                <div className="lg:col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Instrumento</label>
                  <select
                    value={novaTurma.instrumento}
                    onChange={(e) => setNovaTurma({ ...novaTurma, instrumento: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                  >
                    {INSTRUMENTOS.map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
                  </select>
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Dia / Grupo</label>
                  <input
                    type="text"
                    value={novaTurma.dia}
                    onChange={(e) => setNovaTurma({ ...novaTurma, dia: e.target.value })}
                    placeholder="Ex: Terça-feira, Sexta (Quinzenal)"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Início</label>
                  <input
                    type="time"
                    value={novaTurma.inicio}
                    onChange={(e) => setNovaTurma({ ...novaTurma, inicio: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Fim</label>
                  <input
                    type="time"
                    value={novaTurma.fim}
                    onChange={(e) => setNovaTurma({ ...novaTurma, fim: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Bloco (min)</label>
                  <input
                    type="number"
                    min={10}
                    step={5}
                    value={novaTurma.duracao}
                    onChange={(e) => setNovaTurma({ ...novaTurma, duracao: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="lg:col-span-6">
                  <button
                    type="submit"
                    disabled={salvandoTurma}
                    className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition shadow-sm disabled:opacity-60"
                  >
                    {salvandoTurma ? 'Salvando...' : 'Adicionar Turma'}
                  </button>
                </div>
              </form>
              <p className="text-xs text-slate-400 mt-2">
                Se já existe uma turma com esse mesmo polo + instrumento + dia, os horários novos entram dentro dela — não cria uma turma duplicada. Pra um dia com intervalo (ex: almoço), pode preencher esse formulário de novo com o mesmo nome de dia e o outro intervalo de horário — os dois entram na mesma turma automaticamente.
              </p>
            </div>

            {LOCALIZACOES.map((local) => {
              const turmasDoLocal = turmasCadastradas.filter(t => t.local === local.id);
              if (turmasDoLocal.length === 0) return null;
              return (
                <div key={local.id} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                  <h3 className="font-bold text-slate-800 mb-3 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-emerald-600" /> {local.nome}
                  </h3>
                  <div className="space-y-2">
                    {turmasDoLocal.map((t) => (
                      <div key={t.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                        <div className="flex items-center justify-between gap-3 mb-2">
                          <div>
                            <span className="text-xs font-semibold uppercase text-emerald-700">{nomeInstrumento(t.instrumento, INSTRUMENTOS)}</span>
                            <p className="text-sm font-bold text-slate-800">{t.dia}</p>
                            <p className="text-xs text-slate-500">
                              {t.horarios?.[0]?.label?.split(' - ')[0]} até {t.horarios?.[t.horarios.length - 1]?.label?.split(' - ')[1]} · {t.horarios?.length || 0} vaga(s)
                            </p>
                          </div>
                          <button
                            onClick={() => removerTurma(t.id)}
                            className="bg-red-50 hover:bg-red-100 text-red-600 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Remover turma inteira
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200">
                          {(t.horarios || []).map((h) => {
                            const idVaga = `vaga-${t.local}-${t.instrumento}-${t.dia}-${h.value}`;
                            const ocupado = vagasOcupadas.includes(idVaga);
                            return (
                              <button
                                key={h.value}
                                onClick={() => removerHorarioDaTurma(t, h.value)}
                                title={ocupado ? 'Já tem aluno agendado neste horário' : 'Remover só este horário'}
                                className={`group inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border transition ${
                                  ocupado
                                    ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-red-50 hover:border-red-200 hover:text-red-600'
                                }`}
                              >
                                {h.label}
                                <Trash2 className="w-3 h-3 opacity-50 group-hover:opacity-100" />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}

            {turmasCadastradas.length === 0 && (
              <div className="text-center py-12 bg-white rounded-xl border border-dashed border-slate-300 p-6">
                <Clock className="w-12 h-12 text-slate-300 mx-auto mb-2" />
                <p className="text-slate-500 font-medium">Nenhuma turma cadastrada ainda.</p>
                <p className="text-xs text-slate-400 mt-1">Clique em "Restaurar grade padrão" acima ou crie a primeira turma no formulário.</p>
              </div>
            )}
          </div>
        )}

        {abaAtiva === 'vagas' && (
          <div className="space-y-6 max-w-4xl mx-auto">
            {souAdmin && (
              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-4">
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wide text-slate-700">Conferir vagas com os alunos</h3>
                  <p className="text-xs text-slate-500">
                    Compara cada horário marcado como ocupado com os cadastros reais de cada polo.
                  </p>
                </div>
                {diagnosticoVagas.liberar.length === 0 && diagnosticoVagas.ocupar.length === 0 && diagnosticoVagas.duplicadas.length === 0 ? (
                  <p className="text-xs text-emerald-700 font-semibold">Tudo certo: cada vaga ocupada tem um aluno, e cada aluno tem a vaga marcada.</p>
                ) : (
                  <>
                    {diagnosticoVagas.liberar.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <p className="text-xs font-bold text-amber-700 uppercase">Marcadas como ocupadas, mas sem aluno ({diagnosticoVagas.liberar.length})</p>
                          <button
                            onClick={() => corrigirVagas(diagnosticoVagas.liberar, 'liberar')}
                            className="text-[11px] font-bold px-2.5 py-1 rounded-lg text-white bg-amber-600 hover:bg-amber-700 transition"
                          >
                            Liberar todas
                          </button>
                        </div>
                        {diagnosticoVagas.liberar.map((v) => (
                          <div key={v.id} className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-amber-200 bg-amber-50/50">
                            <div className="min-w-0 text-xs">
                              <p className="font-bold text-slate-800">{v.polo}</p>
                              <p className="text-slate-500 truncate">{v.descricao}</p>
                            </div>
                            <button onClick={() => corrigirVagas([v], 'liberar')} className="text-[11px] font-bold px-2.5 py-1 rounded-lg text-amber-800 bg-white border border-amber-300 hover:bg-amber-100 shrink-0">Liberar</button>
                          </div>
                        ))}
                      </div>
                    )}

                    {diagnosticoVagas.ocupar.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <p className="text-xs font-bold text-emerald-700 uppercase">Com aluno, mas livres no sistema ({diagnosticoVagas.ocupar.length})</p>
                          <button
                            onClick={() => corrigirVagas(diagnosticoVagas.ocupar, 'ocupar')}
                            className="text-[11px] font-bold px-2.5 py-1 rounded-lg text-white bg-emerald-600 hover:bg-emerald-700 transition"
                          >
                            Ocupar todas
                          </button>
                        </div>
                        {diagnosticoVagas.ocupar.map((v) => (
                          <div key={v.id} className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-emerald-200 bg-emerald-50/50">
                            <div className="min-w-0 text-xs">
                              <p className="font-bold text-slate-800">{v.polo} · {v.alunos.join(', ')}</p>
                              <p className="text-slate-500 truncate">{v.descricao}</p>
                            </div>
                            <button onClick={() => corrigirVagas([v], 'ocupar')} className="text-[11px] font-bold px-2.5 py-1 rounded-lg text-emerald-800 bg-white border border-emerald-300 hover:bg-emerald-100 shrink-0">Ocupar</button>
                          </div>
                        ))}
                      </div>
                    )}

                    {diagnosticoVagas.duplicadas.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-bold text-red-700 uppercase">Dois alunos no mesmo horário ({diagnosticoVagas.duplicadas.length}) — confira na aba Gestão</p>
                        {diagnosticoVagas.duplicadas.map((v) => (
                          <div key={v.id} className="p-2.5 rounded-lg border border-red-200 bg-red-50/50 text-xs">
                            <p className="font-bold text-slate-800">{v.polo} · {v.alunos.join(' e ')}</p>
                            <p className="text-slate-500">{v.descricao}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-2 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                    <ClipboardList className="w-6 h-6 text-emerald-600" /> Vagas Disponíveis
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Quantas vagas ainda estão livres em cada polo/instrumento, pra você saber onde ainda dá pra oferecer.
                  </p>
                </div>
                <span className="text-sm bg-emerald-100 text-emerald-800 px-3 py-1.5 rounded-full font-bold shrink-0">
                  {relatorioVagas.totalLivres} livre{relatorioVagas.totalLivres === 1 ? '' : 's'} de {relatorioVagas.totalVagas}
                </span>
              </div>

              {relatorioVagas.totalVagas === 0 && (
                <div className="text-center py-12 bg-slate-50 rounded-lg border border-dashed border-slate-300 mt-4">
                  <ClipboardList className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="text-slate-500 font-medium text-sm">Nenhuma turma cadastrada ainda.</p>
                  <p className="text-xs text-slate-400 mt-1">Cadastre a grade na aba "Horários" pra esse relatório aparecer aqui.</p>
                </div>
              )}
            </div>

            {LOCALIZACOES.map((polo) => {
              const dadosPolo = relatorioVagas.porPolo[polo.id];
              if (!dadosPolo || dadosPolo.total === 0) return null;
              return (
                <div key={polo.id} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                  <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-emerald-600" /> {polo.nome}
                    </h3>
                    <span className={`text-xs px-2.5 py-1 rounded-full font-semibold ${dadosPolo.livres > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                      {dadosPolo.livres} livre{dadosPolo.livres === 1 ? '' : 's'} de {dadosPolo.total}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {Object.entries(dadosPolo.porInstrumento).map(([instrumentoId, dadosInstrumento]) => (
                      <div key={instrumentoId} className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                        <div className="flex items-center justify-between gap-3 mb-2">
                          <span className="text-xs font-semibold uppercase text-emerald-700">{nomeInstrumento(instrumentoId, INSTRUMENTOS)}</span>
                          <span className="text-xs text-slate-500 font-medium">
                            {dadosInstrumento.livres} livre{dadosInstrumento.livres === 1 ? '' : 's'} de {dadosInstrumento.total}
                          </span>
                        </div>
                        {dadosInstrumento.vagasLivres.length === 0 ? (
                          <p className="text-xs text-slate-400">Sem vagas livres nesse instrumento agora — está tudo ocupado.</p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {dadosInstrumento.vagasLivres.map((v, i) => (
                              <span
                                key={`${v.dia}-${v.horarioLabel}-${i}`}
                                className="inline-flex items-center px-2 py-1 rounded text-xs font-medium border border-emerald-200 bg-white text-emerald-700"
                              >
                                {v.dia} · {v.horarioLabel}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {abaAtiva === 'banda' && (
          <div className="space-y-6 max-w-4xl mx-auto">
            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                <Users className="w-6 h-6 text-emerald-600" /> Integrantes da Banda
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Lista de gestão própria (nome + função) por polo — aparece também no Portal do Aluno e no Portal da Igreja daquele polo. Não precisa ter cadastro de aluno pra entrar aqui.
              </p>
            </div>

            {LOCALIZACOES.map((polo) => {
              const integrantes = polo.integrantesBanda || [];
              const rascunho = formNovoIntegranteBanda[polo.id] || { nome: '', funcao: FUNCOES_BANDA[0] };
              return (
                <div key={polo.id} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                  <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-emerald-600" /> {polo.nome}
                    </h3>
                    <span className="text-xs px-2.5 py-1 rounded-full font-semibold bg-slate-100 text-slate-500">
                      {integrantes.length} integrante{integrantes.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  {integrantes.length === 0 ? (
                    <p className="text-xs text-slate-400 italic mb-4">Nenhum integrante cadastrado nesse polo ainda.</p>
                  ) : (
                    <div className="space-y-2 mb-4">
                      {integrantes.map((integrante) => (
                        <div key={integrante.id} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50">
                          <input
                            type="text"
                            value={integrante.nome}
                            onChange={(e) => alterarIntegranteBanda(polo.id, integrante.id, 'nome', e.target.value)}
                            className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                          />
                          <select
                            value={integrante.funcao}
                            onChange={(e) => alterarIntegranteBanda(polo.id, integrante.id, 'funcao', e.target.value)}
                            className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                          >
                            {FUNCOES_BANDA.map((f) => <option key={f} value={f}>{f}</option>)}
                          </select>
                          <button
                            type="button"
                            onClick={() => removerIntegranteBanda(polo.id, integrante.id)}
                            className="bg-red-50 hover:bg-red-100 text-red-600 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center justify-center gap-1 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Remover
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-3 border-t border-slate-100">
                    <input
                      type="text"
                      value={rascunho.nome}
                      onChange={(e) => setFormNovoIntegranteBanda({ ...formNovoIntegranteBanda, [polo.id]: { ...rascunho, nome: e.target.value } })}
                      placeholder="Nome do novo integrante"
                      className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                    />
                    <select
                      value={rascunho.funcao}
                      onChange={(e) => setFormNovoIntegranteBanda({ ...formNovoIntegranteBanda, [polo.id]: { ...rascunho, funcao: e.target.value } })}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                    >
                      {FUNCOES_BANDA.map((f) => <option key={f} value={f}>{f}</option>)}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        adicionarIntegranteBanda(polo.id, rascunho.nome, rascunho.funcao);
                        setFormNovoIntegranteBanda({ ...formNovoIntegranteBanda, [polo.id]: { nome: '', funcao: FUNCOES_BANDA[0] } });
                      }}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-1.5 rounded-lg text-sm font-bold transition inline-flex items-center justify-center gap-1.5 shrink-0"
                    >
                      <PlusCircle className="w-4 h-4" /> Adicionar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {abaAtiva === 'financeiro' && (
          <div className="space-y-6 max-w-4xl mx-auto">
            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2 mb-1">
                <TrendingUp className="w-6 h-6 text-emerald-600" /> Relatório Financeiro
              </h2>
              <p className="text-xs text-slate-500">
                Mata Fria, São Luís, Tabernáculo e Água Limpa agora têm a seção "Cobranças por chamada" abaixo. Os outros
                polos (Chalé) seguem com vencimento calculado sozinho: a cada 14 dias (quinzena) — sem precisar digitar nenhuma data.
                Antes do vencimento chegar é "Pendente" (pagamento previsto); depois que chega/passa sem ter sido marcado
                como pago, vira "Atrasado". Quem já está marcado como pago aparece em "Em dia" já mostrando a PRÓXIMA data
                de pagamento (o ciclo seguinte), do mesmo jeito pra todos os polos.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
                <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-center">
                  <p className="text-[10px] font-bold text-green-700 uppercase">Em dia</p>
                  <p className="text-lg font-bold text-green-800">{relatorioFinanceiro.pago.itens.length}</p>
                  <p className="text-[10px] text-green-700">R$ {relatorioFinanceiro.pago.total.toFixed(2)}</p>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-center">
                  <p className="text-[10px] font-bold text-amber-700 uppercase">Pendente</p>
                  <p className="text-lg font-bold text-amber-800">{relatorioFinanceiro.pendente.itens.length}</p>
                  <p className="text-[10px] text-amber-700">R$ {relatorioFinanceiro.pendente.total.toFixed(2)}</p>
                </div>
                <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-center">
                  <p className="text-[10px] font-bold text-red-700 uppercase">Atrasado</p>
                  <p className="text-lg font-bold text-red-800">{relatorioFinanceiro.atrasado.itens.length}</p>
                  <p className="text-[10px] text-red-700">R$ {relatorioFinanceiro.atrasado.total.toFixed(2)}</p>
                </div>
                <div className="bg-slate-100 border border-slate-200 rounded-xl p-3 text-center">
                  <p className="text-[10px] font-bold text-slate-500 uppercase">Sem dados</p>
                  <p className="text-lg font-bold text-slate-600">{relatorioFinanceiro.semDados.itens.length}</p>
                  <p className="text-[10px] text-slate-500">falta config.</p>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-4">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wide text-emerald-800">Cobranças por chamada</h3>
                <p className="text-xs text-slate-500">
                  Geradas sozinhas pelas presenças marcadas na chamada. Mata Fria: R$ 30/aula, cobra ao marcar a 5ª aula.
                  São Luís: R$ 50/aula, por quinzena. Tabernáculo: R$ 600/mês, cobra na 4ª aula do mês. Água Limpa: R$ 200/aula, por quinzena.
                </p>
              </div>
              {(() => {
                const aPagar = cobrancasPorChamada.filter(c => !c.pago);
                const pagas = cobrancasPorChamada.filter(c => c.pago);
                const soma = (lista) => lista.reduce((total, c) => total + c.valor, 0);
                const linhaCobranca = (c) => (
                  <div key={c.id} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-800 truncate">{c.nome}</p>
                      <p className="text-xs text-slate-500">
                        {c.tipo === 'individual' ? 'Individual' : 'Pacote'} · {c.local} · {c.periodo}
                      </p>
                      {c.pago && c.proximo && (
                        <p className="text-xs font-semibold text-green-700 mt-0.5">Próximo pagamento: {c.proximo}</p>
                      )}
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <p className="text-sm font-bold text-slate-800">R$ {c.valor.toFixed(2)}</p>
                      <p className="text-[10px] text-slate-400">Gerada em {dataBrIso(c.vencimento)}</p>
                      {!c.pago && (
                        <button
                          onClick={() => gerarPixCobranca(c)}
                          disabled={gerandoPixCobranca !== null}
                          className="block w-full text-[11px] font-bold px-2.5 py-1 rounded-lg transition text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-50"
                        >
                          {gerandoPixCobranca === c.id ? 'Gerando...' : 'Gerar Pix (QR)'}
                        </button>
                      )}
                      <button
                        onClick={() => alternarCobrancaPaga(c)}
                        className={`block w-full text-[11px] font-bold px-2.5 py-1 rounded-lg transition ${c.pago ? 'text-slate-600 bg-white border border-slate-300 hover:bg-slate-100' : 'text-white bg-emerald-600 hover:bg-emerald-700'}`}
                      >
                        {c.pago ? 'Desfazer pagamento' : 'Marcar como pago'}
                      </button>
                    </div>
                    {pixCobranca?.id === c.id && (
                      <div className="w-full basis-full mt-2 p-3 rounded-lg bg-white border border-emerald-200 space-y-2">
                        <p className="text-xs font-bold text-emerald-800">Pix de {formatarBRL(pixCobranca.valor)} · a baixa é automática quando pago</p>
                        <div className="flex flex-col sm:flex-row gap-3 items-center">
                          {pixCobranca.qrCodeBase64 && (
                            <img src={`data:image/png;base64,${pixCobranca.qrCodeBase64}`} alt="QR Code Pix" className="w-40 h-40" />
                          )}
                          <div className="flex-1 min-w-0 space-y-2 w-full">
                            <textarea readOnly value={pixCobranca.qrCode} rows={3} className="w-full px-2 py-1 border border-slate-300 rounded text-[10px] font-mono" />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => navigator.clipboard.writeText(pixCobranca.qrCode || '')}
                                className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                              >
                                Copiar código
                              </button>
                              <button
                                type="button"
                                onClick={() => setPixCobranca(null)}
                                className="text-[11px] font-semibold px-2.5 py-1 rounded-lg text-slate-600 hover:bg-slate-100"
                              >
                                Fechar
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
                return (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-center">
                        <p className="text-[10px] font-bold text-amber-700 uppercase">A pagar</p>
                        <p className="text-lg font-bold text-amber-800">{aPagar.length}</p>
                        <p className="text-[10px] text-amber-700">R$ {soma(aPagar).toFixed(2)}</p>
                      </div>
                      <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-center">
                        <p className="text-[10px] font-bold text-green-700 uppercase">Pagas</p>
                        <p className="text-lg font-bold text-green-800">{pagas.length}</p>
                        <p className="text-[10px] text-green-700">R$ {soma(pagas).toFixed(2)}</p>
                      </div>
                    </div>
                    {aPagar.length === 0 ? (
                      <p className="text-xs text-slate-400">Nenhuma cobrança a pagar no momento.</p>
                    ) : (
                      <div className="space-y-2">{aPagar.map(linhaCobranca)}</div>
                    )}
                    {pagas.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wide text-green-700">Pagas · próximo pagamento ({pagas.length})</p>
                        {pagas.map(linhaCobranca)}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            {[
              { chave: 'atrasado', titulo: 'Atrasados', cor: 'text-red-700', vazio: 'Nenhuma conta atrasada. 🎉' },
              { chave: 'pendente', titulo: 'Pendentes (pagamento previsto)', cor: 'text-amber-700', vazio: 'Nenhuma conta pendente no momento.' },
              { chave: 'pago', titulo: 'Em dia', cor: 'text-green-700', vazio: 'Nenhuma conta paga ainda.' },
              { chave: 'semDados', titulo: 'Sem dados suficientes pra calcular', cor: 'text-slate-500', vazio: 'Tudo certo — nenhuma conta travada por falta de configuração.' }
            ].map((secao) => (
              <div key={secao.chave} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <h3 className={`text-sm font-bold uppercase tracking-wide mb-3 ${secao.cor}`}>{secao.titulo}</h3>
                {relatorioFinanceiro[secao.chave].itens.length === 0 ? (
                  <p className="text-xs text-slate-400">{secao.vazio}</p>
                ) : (
                  <div className="space-y-2">
                    {relatorioFinanceiro[secao.chave].itens.map((linha, i) => (
                      <div key={`${linha.tipo}-${linha.nome}-${i}`} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-800 truncate">{linha.nome}</p>
                          <p className="text-xs text-slate-500">
                            {linha.tipo === 'individual' ? 'Individual' : 'Pacote/Igreja'} · {linha.local}
                            {linha.numeroRecibo && (
                              <span className="ml-2 text-emerald-700 font-semibold">· Recibo Nº {String(linha.numeroRecibo).padStart(6, '0')}</span>
                            )}
                          </p>
                          {secao.chave === 'semDados' && linha.motivo && (
                            <p className="text-[10px] text-slate-400 mt-0.5">{linha.motivo}</p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold text-slate-800">R$ {linha.valor.toFixed(2)}</p>
                          {linha.vencimento && (
                            <p className="text-[10px] text-slate-400">
                              {secao.chave === 'pago' ? 'Próximo vencimento' : 'Vencimento'}: {new Date(`${linha.vencimento}T00:00:00`).toLocaleDateString('pt-BR')}
                            </p>
                          )}
                          {/* Só faz sentido gerar/ver o recibo de quem já está pago — pendente/atrasado
                              ainda não teve pagamento pra emitir recibo de nada. */}
                          {secao.chave === 'pago' && linha.itemOriginal && (
                            <button
                              onClick={() => linha.origem === 'igreja' ? abrirReciboIgreja(linha.itemOriginal) : abrirRecibo(linha.itemOriginal)}
                              className="mt-1 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 underline"
                            >
                              {linha.numeroRecibo ? 'Ver recibo' : 'Gerar recibo'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {/* Despesas e metas — parte da "estrutura completa para financeiro" pedida:
                registro de gastos (pra abater da receita) e meta de faturamento por
                polo/mês (pra comparar quanto já faturou contra quanto queria faturar). As
                duas alimentam o relatório financeiro completo da aba "Relatórios". */}
            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              <h3 className="text-sm font-bold uppercase tracking-wide text-slate-700 mb-3 flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-emerald-600" /> Despesas
              </h3>
              <form onSubmit={adicionarDespesa} className="grid grid-cols-1 sm:grid-cols-5 gap-2 mb-4">
                <input
                  type="date"
                  required
                  value={novaDespesa.data}
                  onChange={(e) => setNovaDespesa({ ...novaDespesa, data: e.target.value })}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
                <input
                  type="text"
                  required
                  value={novaDespesa.descricao}
                  onChange={(e) => setNovaDespesa({ ...novaDespesa, descricao: e.target.value })}
                  placeholder="Descrição (ex: Aluguel da sala)"
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm sm:col-span-2"
                />
                <input
                  type="text"
                  value={novaDespesa.categoria}
                  onChange={(e) => setNovaDespesa({ ...novaDespesa, categoria: e.target.value })}
                  placeholder="Categoria (ex: Aluguel)"
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
                <select
                  value={novaDespesa.poloId}
                  onChange={(e) => setNovaDespesa({ ...novaDespesa, poloId: e.target.value })}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                >
                  <option value="">Geral (todos os polos)</option>
                  {LOCALIZACOES.map((polo) => (
                    <option key={polo.id} value={polo.id}>{polo.nome}</option>
                  ))}
                </select>
                <div className="flex gap-2 sm:col-span-5">
                  <input
                    type="text"
                    required
                    inputMode="decimal"
                    value={novaDespesa.valor}
                    onChange={(e) => setNovaDespesa({ ...novaDespesa, valor: e.target.value })}
                    placeholder="Valor (R$)"
                    className="px-3 py-2 border border-slate-300 rounded-lg text-sm w-32"
                  />
                  <button
                    type="submit"
                    disabled={salvandoDespesa}
                    className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-bold transition"
                  >
                    {salvandoDespesa ? 'Salvando...' : 'Adicionar despesa'}
                  </button>
                </div>
              </form>

              {despesasCadastradas.length === 0 ? (
                <p className="text-xs text-slate-400">Nenhuma despesa cadastrada ainda.</p>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {despesasCadastradas
                    .slice()
                    .sort((a, b) => (a.data < b.data ? 1 : -1))
                    .map((d) => (
                      <div key={d.id} className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 truncate">{d.descricao}</p>
                          <p className="text-slate-500">
                            {new Date(`${d.data}T00:00:00`).toLocaleDateString('pt-BR')} · {d.categoria || 'Outras'}
                            {d.poloId && ` · ${LOCALIZACOES.find((l) => l.id === d.poloId)?.nome || d.poloId}`}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-bold text-red-700">R$ {Number(d.valor || 0).toFixed(2)}</span>
                          <button
                            type="button"
                            onClick={() => removerDespesa(d.id)}
                            className="text-slate-400 hover:text-red-500 font-bold"
                            title="Excluir despesa"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              <h3 className="text-sm font-bold uppercase tracking-wide text-slate-700 mb-3 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600" /> Metas de Faturamento por Polo/Mês
              </h3>
              <form onSubmit={adicionarOuAtualizarMeta} className="grid grid-cols-1 sm:grid-cols-4 gap-2 mb-1">
                <select
                  required
                  value={novaMeta.poloId}
                  onChange={(e) => setNovaMeta({ ...novaMeta, poloId: e.target.value })}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                >
                  <option value="">Selecione o polo...</option>
                  {LOCALIZACOES.map((polo) => (
                    <option key={polo.id} value={polo.id}>{polo.nome}</option>
                  ))}
                </select>
                <input
                  type="month"
                  required
                  value={novaMeta.mes}
                  onChange={(e) => setNovaMeta({ ...novaMeta, mes: e.target.value })}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
                <input
                  type="text"
                  required
                  inputMode="decimal"
                  value={novaMeta.valorMeta}
                  onChange={(e) => setNovaMeta({ ...novaMeta, valorMeta: e.target.value })}
                  placeholder="Meta (R$)"
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
                <button
                  type="submit"
                  disabled={salvandoMeta}
                  className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-bold transition"
                >
                  {salvandoMeta ? 'Salvando...' : 'Salvar meta'}
                </button>
              </form>
              <p className="text-[11px] text-slate-400 mb-3">Cadastrar de novo a meta do mesmo polo/mês atualiza o valor (não duplica).</p>

              {metasCadastradas.length === 0 ? (
                <p className="text-xs text-slate-400">Nenhuma meta cadastrada ainda.</p>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {metasCadastradas
                    .slice()
                    .sort((a, b) => (a.mes < b.mes ? 1 : -1))
                    .map((m) => (
                      <div key={m.id} className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800">{LOCALIZACOES.find((l) => l.id === m.poloId)?.nome || m.poloId}</p>
                          <p className="text-slate-500">{m.mes}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-bold text-emerald-700">R$ {Number(m.valorMeta || 0).toFixed(2)}</span>
                          <button
                            type="button"
                            onClick={() => removerMeta(m.id)}
                            className="text-slate-400 hover:text-red-500 font-bold"
                            title="Excluir meta"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}

        {abaAtiva === 'igrejas' && (
          <div className="space-y-6 max-w-4xl mx-auto">
            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              <div className="mb-4 pb-4 border-b border-slate-100">
                <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                  <BookOpen className="w-6 h-6 text-emerald-600" /> Igrejas Mantenedoras
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Cadastre a igreja que mantém/paga o pacote de um polo, e gere UMA cobrança Pix única
                  pro polo inteiro — em vez de cobrar aluno por aluno. Isso não muda nada no que já
                  existia: os campos de pagamento de cada aluno na aba Pagamentos e o botão de Pix no
                  Portal do Aluno continuam funcionando do mesmo jeito.
                </p>
              </div>

              {erroIgreja && (
                <div className="mb-4 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{erroIgreja}</span>
                </div>
              )}

              <form onSubmit={adicionarIgreja} className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end bg-slate-50 p-4 rounded-lg border border-slate-200 mb-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Nome da Igreja</label>
                  <input
                    type="text"
                    value={novaIgreja.nome}
                    onChange={(e) => setNovaIgreja({ ...novaIgreja, nome: e.target.value })}
                    placeholder="Ex: Igreja Tabernáculo (Penha do Côco)"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Polo que ela mantém</label>
                  <select
                    value={novaIgreja.poloId}
                    onChange={(e) => setNovaIgreja({ ...novaIgreja, poloId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">Selecione o polo...</option>
                    {LOCALIZACOES.map((polo) => (
                      <option key={polo.id} value={polo.id}>{polo.nome}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Responsável (opcional)</label>
                  <input
                    type="text"
                    value={novaIgreja.responsavel}
                    onChange={(e) => setNovaIgreja({ ...novaIgreja, responsavel: e.target.value })}
                    placeholder="Ex: Pastor João"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Telefone (opcional)</label>
                  <input
                    type="text"
                    value={novaIgreja.telefone}
                    onChange={(e) => setNovaIgreja({ ...novaIgreja, telefone: e.target.value })}
                    placeholder="Ex: (98) 90000-0000"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={salvandoIgreja}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition shadow-sm disabled:opacity-60"
                  >
                    {salvandoIgreja ? 'Salvando...' : 'Adicionar Igreja'}
                  </button>
                </div>
              </form>

              {erroPixIgreja && (
                <div className="mb-4 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{erroPixIgreja}</span>
                </div>
              )}

              {dadosPixIgreja && (
                <div className="mb-4 bg-white border-4 border-double border-emerald-700 rounded-2xl p-6 text-center shadow-xl max-w-sm mx-auto">
                  <h3 className="text-base font-bold text-emerald-900 mb-1">Pagamento via Pix da Igreja</h3>
                  <p className="text-xs text-slate-500 mb-4">Escaneie o QR Code ou copie o código no app do banco do responsável pelo pagamento.</p>
                  {dadosPixIgreja.qrCodeBase64 && (
                    <img
                      src={`data:image/png;base64,${dadosPixIgreja.qrCodeBase64}`}
                      alt="QR Code Pix"
                      className="mx-auto mb-4 w-48 h-48 rounded-lg border border-slate-200"
                    />
                  )}
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(dadosPixIgreja.qrCode || '').then(() => {
                        setMensagemSucesso('Código Pix copiado!');
                        setTimeout(() => setMensagemSucesso(''), 3000);
                      }).catch(() => {
                        setMensagemSucesso('Não foi possível copiar automaticamente — copie o código manualmente.');
                        setTimeout(() => setMensagemSucesso(''), 4000);
                      });
                    }}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-xs font-bold transition mb-2"
                  >
                    Copiar código Pix
                  </button>
                  <button
                    onClick={() => { setDadosPixIgreja(null); setIgrejaComPixAberto(null); }}
                    className="w-full text-xs text-slate-500 hover:text-slate-700 transition"
                  >
                    Cancelar
                  </button>
                  <p className="text-[11px] text-slate-400 mt-4">
                    A confirmação é automática — assim que o pagamento cair, essa tela fecha sozinha e o
                    status da igreja muda pra "Pago".
                  </p>
                </div>
              )}

              <div className="space-y-2">
                {igrejasCadastradas.map((igreja) => (
                  <div key={igreja.id} className="p-4 rounded-lg border border-slate-200 bg-slate-50">
                    {editandoIgreja?.id === igreja.id ? (
                      <form onSubmit={salvarEdicaoIgreja} className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-end">
                        <input
                          type="text"
                          value={editandoIgreja.nome}
                          onChange={(e) => setEditandoIgreja({ ...editandoIgreja, nome: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                        />
                        <select
                          value={editandoIgreja.poloId}
                          onChange={(e) => setEditandoIgreja({ ...editandoIgreja, poloId: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                        >
                          <option value="">Selecione o polo...</option>
                          {LOCALIZACOES.map((polo) => (
                            <option key={polo.id} value={polo.id}>{polo.nome}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={editandoIgreja.responsavel}
                          onChange={(e) => setEditandoIgreja({ ...editandoIgreja, responsavel: e.target.value })}
                          placeholder="Responsável"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                        />
                        <input
                          type="text"
                          value={editandoIgreja.telefone}
                          onChange={(e) => setEditandoIgreja({ ...editandoIgreja, telefone: e.target.value })}
                          placeholder="Telefone"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                        />
                        <div className="flex gap-2 sm:col-span-2">
                          <button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 rounded-lg text-xs font-semibold transition">Salvar</button>
                          <button type="button" onClick={cancelarEdicaoIgreja} className="bg-slate-200 hover:bg-slate-300 text-slate-700 px-3 py-2 rounded-lg text-xs font-semibold transition">Cancelar</button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-3 mb-3">
                          <div>
                            <p className="text-sm font-bold text-slate-800">{igreja.nome}</p>
                            <p className="text-xs text-slate-500">
                              Polo: {LOCALIZACOES.find(l => l.id === igreja.poloId)?.nome || 'Polo não encontrado'}
                              {igreja.responsavel ? ` · ${igreja.responsavel}` : ''}
                              {igreja.telefone ? ` · ${igreja.telefone}` : ''}
                            </p>
                            <p className="text-xs text-slate-400 mt-0.5">
                              {agendamentos.filter(a => a.local === igreja.poloId).length} aluno(s) nesse polo
                            </p>
                          </div>
                          <div className="flex gap-2 shrink-0">
                            <button
                              onClick={() => iniciarEdicaoIgreja(igreja)}
                              className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-medium transition"
                            >
                              Editar
                            </button>
                            <button
                              onClick={() => removerIgreja(igreja)}
                              className="bg-red-50 hover:bg-red-100 text-red-600 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Remover
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-slate-200">
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Forma</label>
                            <select
                              value={igreja.formaPagamento || 'pix'}
                              onChange={(e) => alterarFormaPagamentoIgreja(igreja.id, e.target.value)}
                              className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                            >
                              <option value="pix">Pix</option>
                              <option value="dinheiro">Dinheiro</option>
                              <option value="outro">Outro</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Data do pagamento</label>
                            <input
                              type="date"
                              value={igreja.dataPagamento || ''}
                              onChange={(e) => alterarDataPagamentoIgreja(igreja.id, e.target.value)}
                              className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                            />
                          </div>
                          <div className="col-span-2 sm:col-span-1">
                            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Valor combinado (R$)</label>
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={igreja.valorCombinado ?? ''}
                                onChange={(e) => alterarValorCombinadoIgreja(igreja.id, e.target.value)}
                                placeholder="0,00"
                                className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                              />
                              <button
                                type="button"
                                onClick={() => alterarValorCombinadoIgreja(igreja.id, String(VALOR_PACOTE_POR_POLO[igreja.poloId] ?? VALOR_PACOTE_PADRAO_OUTROS))}
                                className="shrink-0 text-[10px] font-semibold text-emerald-700 hover:text-emerald-900 underline whitespace-nowrap"
                              >
                                sugestão
                              </button>
                            </div>
                          </div>
                          <div className="flex flex-col items-start gap-1">
                            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Status</label>
                            {numParcelasDoPolo(igreja.poloId) > 1 ? (
                              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                                Ver parcelas ↓
                              </span>
                            ) : (
                              <button
                                onClick={() => alternarPagamentoIgreja(igreja.id, igreja.pago)}
                                className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition ${igreja.pago ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}
                              >
                                {igreja.pago ? 'PAGO ✓' : 'PENDENTE ✕'}
                              </button>
                            )}
                          </div>
                        </div>

                        {numParcelasDoPolo(igreja.poloId) > 1 && (
                          // Pacote dividido em parcelas (ex: Água Limpa, 2x) — cada parcela
                          // tem seu próprio valor/data/status (ver PARCELAS_POR_POLO).
                          <div className="mt-3 pt-3 border-t border-slate-200 grid gap-2 sm:grid-cols-2">
                            {Array.from({ length: numParcelasDoPolo(igreja.poloId) }, (_, i) => i + 1).map((n) => {
                              // Campo de valor começa vazio de propósito — só é preenchido no dia
                              // real do pagamento (com o valor combinado, ou clicando "usar sugestão").
                              const valorSugeridoParcela = (Number(igreja.valorCombinado) || 0) / numParcelasDoPolo(igreja.poloId);
                              const pagoParcela = !!igreja[`parcela${n}Pago`];
                              return (
                                <div key={n} className="bg-slate-50 border border-slate-200 rounded-lg p-2 space-y-1.5">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-bold text-slate-600">Parcela {n}/{numParcelasDoPolo(igreja.poloId)}</span>
                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${pagoParcela ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                                      {pagoParcela ? 'PAGO ✓' : 'PENDENTE ✕'}
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-2 gap-1.5">
                                    <div>
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={igreja[`parcela${n}Valor`] ?? ''}
                                        onChange={(e) => alterarValorParcelaIgreja(igreja.id, n, e.target.value)}
                                        placeholder={`Sugestão: ${formatarBRL(valorSugeridoParcela)}`}
                                        className="w-full px-2 py-1 border border-slate-300 rounded-lg text-[11px] bg-white focus:ring-2 focus:ring-emerald-500"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => alterarValorParcelaIgreja(igreja.id, n, String(valorSugeridoParcela))}
                                        className="mt-0.5 text-[9px] font-semibold text-emerald-700 hover:text-emerald-900 underline"
                                      >
                                        usar sugestão
                                      </button>
                                    </div>
                                    <input
                                      type="date"
                                      value={igreja[`parcela${n}DataPagamento`] || ''}
                                      onChange={(e) => alterarDataPagamentoParcelaIgreja(igreja.id, n, e.target.value)}
                                      className="w-full px-2 py-1 border border-slate-300 rounded-lg text-[11px] bg-white focus:ring-2 focus:ring-emerald-500"
                                    />
                                  </div>
                                  <button
                                    onClick={() => alternarPagamentoParcelaIgreja(igreja.id, n, pagoParcela)}
                                    className={`w-full px-2 py-1 rounded-lg text-[11px] font-bold transition ${pagoParcela ? 'bg-amber-600 hover:bg-amber-700 text-white' : 'bg-green-600 hover:bg-green-700 text-white'}`}
                                  >
                                    {pagoParcela ? 'Marcar Pendente' : 'Marcar como Pago'}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {!igreja.pago && (
                          igreja.valorCombinado ? (
                            <button
                              onClick={() => gerarPixIgreja(igreja)}
                              disabled={gerandoPixIgreja}
                              className="mt-3 w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-3 py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5"
                            >
                              <DollarSign className="w-3.5 h-3.5" />
                              {gerandoPixIgreja && igrejaComPixAberto !== igreja.id ? 'Gerando Pix...' : `Gerar Pix de ${formatarBRL(igreja.valorCombinado)} pra essa igreja`}
                            </button>
                          ) : (
                            <p className="text-[11px] text-slate-400 mt-3 italic">Defina o valor combinado acima pra poder gerar o Pix.</p>
                          )
                        )}
                        {numParcelasDoPolo(igreja.poloId) > 1 && (
                          <p className="text-[10px] text-slate-400 italic mt-1.5">
                            O Pix acima (se usado) é sempre pelo valor combinado total — o controle de cada parcela é só pra acompanhamento aqui no sistema.
                          </p>
                        )}

                        {igreja.dataPagamento && (
                          <button
                            onClick={() => abrirReciboIgreja(igreja)}
                            className="mt-2 w-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5"
                          >
                            <Printer className="w-3.5 h-3.5" /> Gerar Recibo (em nome da igreja)
                          </button>
                        )}

                        <div className="mt-3 pt-3 border-t border-slate-200">
                          {igreja.email ? (
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <p className="text-[11px] text-slate-500">
                                <KeyRound className="w-3.5 h-3.5 inline -mt-0.5 mr-1 text-emerald-600" />
                                Acesso liberado: <span className="font-semibold text-slate-700">{igreja.email}</span>
                              </p>
                              <button
                                type="button"
                                onClick={() => {
                                  setAcessoIgrejaAberto(igreja.id);
                                  setFormAcessoIgreja({ email: igreja.email, senha: '' });
                                  setErroAcessoIgreja('');
                                }}
                                className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 underline whitespace-nowrap"
                              >
                                Redefinir senha / polo
                              </button>
                            </div>
                          ) : (
                            acessoIgrejaAberto !== igreja.id && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAcessoIgrejaAberto(igreja.id);
                                  setFormAcessoIgreja({ email: '', senha: '' });
                                  setErroAcessoIgreja('');
                                }}
                                className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5"
                              >
                                <KeyRound className="w-3.5 h-3.5" /> Criar acesso da igreja (Portal da Igreja)
                              </button>
                            )
                          )}

                          {acessoIgrejaAberto === igreja.id && (
                            <form
                              onSubmit={(e) => criarOuRedefinirAcessoIgreja(igreja, e)}
                              className="mt-2 space-y-2 bg-slate-50 p-3 rounded-lg border border-slate-200"
                            >
                              {erroAcessoIgreja && (
                                <div className="bg-red-50 border border-red-200 text-red-700 p-2 rounded-lg text-[11px] flex items-center gap-1.5">
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                  <span>{erroAcessoIgreja}</span>
                                </div>
                              )}
                              <input
                                type="email"
                                required
                                placeholder="E-mail de acesso da igreja"
                                value={formAcessoIgreja.email}
                                onChange={(e) => setFormAcessoIgreja({ ...formAcessoIgreja, email: e.target.value })}
                                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500"
                              />
                              <input
                                type="text"
                                required
                                placeholder="Senha (mínimo 6 caracteres)"
                                value={formAcessoIgreja.senha}
                                onChange={(e) => setFormAcessoIgreja({ ...formAcessoIgreja, senha: e.target.value })}
                                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500"
                              />
                              <p className="text-[10px] text-slate-400">
                                Anote essa senha antes de salvar — depois de salva, só dá pra ver de novo redefinindo.
                              </p>
                              <div className="flex gap-2">
                                <button
                                  type="submit"
                                  disabled={salvandoAcessoIgreja}
                                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition"
                                >
                                  {salvandoAcessoIgreja ? 'Salvando...' : 'Salvar acesso'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => { setAcessoIgrejaAberto(null); setErroAcessoIgreja(''); }}
                                  className="bg-slate-200 hover:bg-slate-300 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-semibold transition"
                                >
                                  Cancelar
                                </button>
                              </div>
                            </form>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                ))}
                {igrejasCadastradas.length === 0 && (
                  <div className="text-center py-8 bg-slate-50 rounded-lg border border-dashed border-slate-300">
                    <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                    <p className="text-slate-500 font-medium text-sm">Nenhuma igreja cadastrada ainda.</p>
                    <p className="text-xs text-slate-400 mt-1">Cadastre a igreja mantenedora de um polo no formulário acima pra gerar a cobrança consolidada.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {abaAtiva === 'relatorios' && (
          <div className="space-y-4 max-w-5xl mx-auto">
            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
              <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-3">
                <FileText className="w-5 h-5 text-emerald-600" /> Relatórios
              </h2>
              <div className="flex flex-wrap gap-2 mb-3">
                {[
                  { chave: 'financeiro', label: 'Financeiro' },
                  { chave: 'chamada', label: 'Chamada/Frequência' },
                  { chave: 'pagamentos', label: 'Pagamentos' },
                  { chave: 'alunos', label: 'Geral de Alunos' },
                  { chave: 'aulas', label: 'Aulas por Aluno' },
                ].map((r) => (
                  <button
                    key={r.chave}
                    type="button"
                    onClick={() => setAbaRelatorio(r.chave)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${abaRelatorio === r.chave ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-end gap-3 pt-3 border-t border-slate-200">
                {(abaRelatorio === 'financeiro' || abaRelatorio === 'chamada' || abaRelatorio === 'aulas') && (
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">Mês</label>
                    <input
                      type="month"
                      value={relatorioMesFiltro}
                      onChange={(e) => setRelatorioMesFiltro(e.target.value)}
                      className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">Polo</label>
                  <select
                    value={relatorioPoloFiltro}
                    onChange={(e) => setRelatorioPoloFiltro(e.target.value)}
                    className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="">Todos os polos</option>
                    {LOCALIZACOES.map((polo) => (
                      <option key={polo.id} value={polo.id}>{polo.nome}</option>
                    ))}
                  </select>
                </div>

                {abaRelatorio !== 'financeiro' && (
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">Instrumento</label>
                    <select
                      value={relatorioInstrumentoFiltro}
                      onChange={(e) => setRelatorioInstrumentoFiltro(e.target.value)}
                      className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
                    >
                      <option value="">Todos os instrumentos</option>
                      {INSTRUMENTOS.map((inst) => (
                        <option key={inst.id} value={inst.id}>{inst.nome}</option>
                      ))}
                    </select>
                  </div>
                )}

                {abaRelatorio === 'aulas' && (
                  <>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">Aluno</label>
                      <select
                        value={relatorioAlunoFiltro}
                        onChange={(e) => setRelatorioAlunoFiltro(e.target.value)}
                        className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm max-w-[220px]"
                      >
                        <option value="">Todos (resumo)</option>
                        {[...agendamentos]
                          .filter((a) => !relatorioPoloFiltro || a.local === relatorioPoloFiltro)
                          .filter((a) => !relatorioInstrumentoFiltro || a.instrumento === relatorioInstrumentoFiltro)
                          .sort((a, b) => (a.nome || '').localeCompare(b.nome || ''))
                          .map((a) => (
                            <option key={a.id} value={a.id}>{a.nome || '(sem nome)'}</option>
                          ))}
                      </select>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-600 pb-2">
                      <input type="checkbox" checked={relatorioAulasTodoPeriodo} onChange={(e) => setRelatorioAulasTodoPeriodo(e.target.checked)} />
                      Todo o período
                    </label>
                  </>
                )}

                <div className="flex gap-2 ml-auto">
                  <button
                    type="button"
                    disabled={gerandoPdfRelatorio}
                    onClick={() => baixarPdfElemento(relatorioConteudoRef, `relatorio-${abaRelatorio}-${relatorioMesFiltro}.pdf`)}
                    className="bg-slate-700 hover:bg-slate-800 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition"
                  >
                    <Download className="w-3.5 h-3.5" /> {gerandoPdfRelatorio ? 'Gerando...' : 'Baixar PDF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (abaRelatorio === 'financeiro') {
                        baixarCsv(`relatorio-financeiro-${relatorioMesFiltro}.csv`,
                          ['Polo', 'Receita (R$)', 'Despesas (R$)', 'Saldo (R$)', 'Meta (R$)'],
                          relatorioFinanceiroMensal.linhas.map((l) => [l.poloNome, l.receita.toFixed(2), l.despesas.toFixed(2), (l.receita - l.despesas).toFixed(2), l.meta.toFixed(2)])
                        );
                      } else if (abaRelatorio === 'chamada') {
                        baixarCsv(`relatorio-chamada-${relatorioMesFiltro}.csv`,
                          ['Aluno', 'Polo', 'Instrumento', 'Aulas com chamada', 'Presenças', 'Faltas', 'Frequência (%)'],
                          relatorioChamadaAgregado.map((l) => [l.nome, l.polo, l.instrumento, l.aulasComChamada, l.presencas, l.faltas, l.frequenciaPct])
                        );
                      } else if (abaRelatorio === 'pagamentos') {
                        baixarCsv('relatorio-pagamentos.csv',
                          ['Nome', 'Tipo', 'Polo', 'Status', 'Valor (R$)', 'Vencimento'],
                          relatorioPagamentosFlat.map((l) => [l.nome, l.tipo === 'individual' ? 'Individual' : 'Pacote/Igreja', l.local, l.statusRotulo, l.valor.toFixed(2), l.vencimento || ''])
                        );
                      } else if (abaRelatorio === 'aulas') {
                        baixarCsv(relatorioAlunoFiltro ? 'aulas-do-aluno.csv' : 'aulas-por-aluno.csv',
                          ['Aluno', 'Polo', 'Data', 'Horário', 'Presença', 'Aula extra', 'Avaliação', 'Pagamento', 'Valor (R$)'],
                          relatorioAulasDetalhesTodos.flatMap((d) => d.linhas.map((l) => [
                            d.item.nome || '',
                            d.polo,
                            dataBrAula(l.data),
                            l.horario,
                            rotuloSituacaoAula[l.situacao],
                            l.extra ? 'Sim' : 'Não',
                            l.avaliacoes.join(' | '),
                            l.cobranca ? (l.cobranca.pago ? 'Pago' : 'A pagar') : '',
                            l.cobranca ? l.cobranca.valor.toFixed(2) : '',
                          ]))
                        );
                      } else {
                        baixarCsv('relatorio-geral-alunos.csv',
                          ['Nome', 'Telefone', 'Polo', 'Instrumento', 'Dia', 'Horário', 'Tipo de pagamento', 'Pago'],
                          relatorioGeralAlunos.map((l) => [l.nome, l.telefone, l.polo, l.instrumento, l.dia, l.horario, l.tipoPagamento, l.pago])
                        );
                      }
                    }}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition"
                  >
                    <FileText className="w-3.5 h-3.5" /> Baixar CSV (Excel)
                  </button>
                </div>
              </div>
            </div>

            <div ref={relatorioConteudoRef} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              {abaRelatorio === 'financeiro' && (
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wide text-slate-700 mb-3">Financeiro — {relatorioMesFiltro}</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                    <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-center">
                      <p className="text-[10px] font-bold text-green-700 uppercase">Receita</p>
                      <p className="text-base font-bold text-green-800">R$ {relatorioFinanceiroMensal.totalReceita.toFixed(2)}</p>
                    </div>
                    <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-center">
                      <p className="text-[10px] font-bold text-red-700 uppercase">Despesas</p>
                      <p className="text-base font-bold text-red-800">R$ {relatorioFinanceiroMensal.totalDespesas.toFixed(2)}</p>
                    </div>
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-center">
                      <p className="text-[10px] font-bold text-emerald-700 uppercase">Saldo</p>
                      <p className="text-base font-bold text-emerald-800">R$ {relatorioFinanceiroMensal.totalSaldo.toFixed(2)}</p>
                    </div>
                    <div className="bg-slate-100 border border-slate-200 rounded-xl p-3 text-center">
                      <p className="text-[10px] font-bold text-slate-500 uppercase">Meta</p>
                      <p className="text-base font-bold text-slate-700">R$ {relatorioFinanceiroMensal.totalMeta.toFixed(2)}</p>
                    </div>
                  </div>
                  {relatorioFinanceiroMensal.linhas.length === 0 ? (
                    <p className="text-xs text-slate-400">Nenhum polo com receita, despesa ou meta nesse mês.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="text-left text-slate-500 border-b border-slate-200">
                            <th className="py-2 pr-3">Polo</th>
                            <th className="py-2 pr-3 text-right">Receita</th>
                            <th className="py-2 pr-3 text-right">Despesas</th>
                            <th className="py-2 pr-3 text-right">Saldo</th>
                            <th className="py-2 pr-3 text-right">Meta</th>
                            <th className="py-2 pr-3 text-right">% da meta</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {relatorioFinanceiroMensal.linhas.map((l) => (
                            <tr key={l.poloId}>
                              <td className="py-2 pr-3 font-semibold text-slate-800">{l.poloNome}</td>
                              <td className="py-2 pr-3 text-right text-green-700">R$ {l.receita.toFixed(2)}</td>
                              <td className="py-2 pr-3 text-right text-red-700">R$ {l.despesas.toFixed(2)}</td>
                              <td className="py-2 pr-3 text-right font-semibold">R$ {(l.receita - l.despesas).toFixed(2)}</td>
                              <td className="py-2 pr-3 text-right text-slate-500">{l.meta > 0 ? `R$ ${l.meta.toFixed(2)}` : '—'}</td>
                              <td className="py-2 pr-3 text-right text-slate-500">{l.meta > 0 ? `${Math.round((l.receita / l.meta) * 100)}%` : '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {relatorioFinanceiroMensal.despesasGerais > 0 && !relatorioPoloFiltro && (
                        <p className="text-[11px] text-slate-400 mt-2">+ R$ {relatorioFinanceiroMensal.despesasGerais.toFixed(2)} em despesas gerais (sem polo específico), já somadas no total de despesas.</p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {abaRelatorio === 'chamada' && (
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wide text-slate-700 mb-3">Chamada/Frequência — {relatorioMesFiltro}</h3>
                  {relatorioChamadaAgregado.length === 0 ? (
                    <p className="text-xs text-slate-400">Nenhuma chamada registrada nesse mês (aba Pauta).</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="text-left text-slate-500 border-b border-slate-200">
                            <th className="py-2 pr-3">Aluno</th>
                            <th className="py-2 pr-3">Polo</th>
                            <th className="py-2 pr-3">Instrumento</th>
                            <th className="py-2 pr-3 text-right">Aulas</th>
                            <th className="py-2 pr-3 text-right">Presenças</th>
                            <th className="py-2 pr-3 text-right">Faltas</th>
                            <th className="py-2 pr-3 text-right">Frequência</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {relatorioChamadaAgregado.map((l, i) => (
                            <tr key={i}>
                              <td className="py-2 pr-3 font-semibold text-slate-800">{l.nome}</td>
                              <td className="py-2 pr-3 text-slate-500">{l.polo}</td>
                              <td className="py-2 pr-3 text-slate-500 capitalize">{l.instrumento}</td>
                              <td className="py-2 pr-3 text-right">{l.aulasComChamada}</td>
                              <td className="py-2 pr-3 text-right text-emerald-700">{l.presencas}</td>
                              <td className="py-2 pr-3 text-right text-red-600">{l.faltas}</td>
                              <td className="py-2 pr-3 text-right font-bold">{l.frequenciaPct}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {abaRelatorio === 'pagamentos' && (
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wide text-slate-700 mb-3">Pagamentos</h3>
                  {relatorioPagamentosFlat.length === 0 ? (
                    <p className="text-xs text-slate-400">Nenhuma conta encontrada.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="text-left text-slate-500 border-b border-slate-200">
                            <th className="py-2 pr-3">Nome</th>
                            <th className="py-2 pr-3">Tipo</th>
                            <th className="py-2 pr-3">Polo</th>
                            <th className="py-2 pr-3">Status</th>
                            <th className="py-2 pr-3 text-right">Valor</th>
                            <th className="py-2 pr-3 text-right">Vencimento</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {relatorioPagamentosFlat.map((l, i) => (
                            <tr key={i}>
                              <td className="py-2 pr-3 font-semibold text-slate-800">{l.nome}</td>
                              <td className="py-2 pr-3 text-slate-500">{l.tipo === 'individual' ? 'Individual' : 'Pacote/Igreja'}</td>
                              <td className="py-2 pr-3 text-slate-500">{l.local}</td>
                              <td className="py-2 pr-3">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${l.status === 'pago' ? 'bg-green-100 text-green-700' : l.status === 'atrasado' ? 'bg-red-100 text-red-700' : l.status === 'pendente' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-500'}`}>
                                  {l.statusRotulo}
                                </span>
                              </td>
                              <td className="py-2 pr-3 text-right">R$ {l.valor.toFixed(2)}</td>
                              <td className="py-2 pr-3 text-right text-slate-500">{l.vencimento ? new Date(`${l.vencimento}T00:00:00`).toLocaleDateString('pt-BR') : '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {abaRelatorio === 'aulas' && (
                <div className="space-y-6">
                  {!relatorioAlunoFiltro && (
                    <div>
                      <h3 className="text-sm font-bold uppercase tracking-wide text-slate-700 mb-1">
                        Aulas por aluno — {relatorioAulasTodoPeriodo || !relatorioMesFiltro ? 'todo o período' : relatorioMesFiltro}
                      </h3>
                      <p className="text-[11px] text-slate-400 mb-3">Resumo de cada aluno. Abaixo, o detalhe de cada um: datas, presença, avaliações e pagamentos.</p>
                      {relatorioAulasAlunos.length === 0 ? (
                        <p className="text-xs text-slate-400">Nenhum aluno encontrado.</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="text-left text-slate-500 border-b border-slate-200">
                                <th className="py-2 pr-3">Aluno</th>
                                <th className="py-2 pr-3">Polo</th>
                                <th className="py-2 pr-3">Instrumento</th>
                                <th className="py-2 pr-3 text-right">Aulas</th>
                                <th className="py-2 pr-3 text-right">Presenças</th>
                                <th className="py-2 pr-3 text-right">Faltas</th>
                                <th className="py-2 pr-3 text-right">Sem chamada</th>
                                <th className="py-2 pr-3 text-right">Avaliações</th>
                                <th className="py-2 pr-3 text-right">Cobrado</th>
                                <th className="py-2 pr-3 text-right">Pago</th>
                                <th className="py-2 pr-3 text-right">Em aberto</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {relatorioAulasAlunos.map((l) => (
                                <tr key={l.id}>
                                  <td className="py-2 pr-3 font-semibold text-slate-800">{l.nome}</td>
                                  <td className="py-2 pr-3 text-slate-500">{l.polo}</td>
                                  <td className="py-2 pr-3 text-slate-500 capitalize">{l.instrumento}</td>
                                  <td className="py-2 pr-3 text-right">{l.aulas}</td>
                                  <td className="py-2 pr-3 text-right text-green-700">{l.presencas}</td>
                                  <td className="py-2 pr-3 text-right text-red-700">{l.faltas}</td>
                                  <td className="py-2 pr-3 text-right text-amber-700">{l.semChamada}</td>
                                  <td className="py-2 pr-3 text-right">{l.avaliacoes}</td>
                                  <td className="py-2 pr-3 text-right">{l.pacote ? <span className="text-[10px] text-slate-400">pacote do polo</span> : `R$ ${l.cobrado.toFixed(2)}`}</td>
                                  <td className="py-2 pr-3 text-right text-green-700">{l.pacote ? '—' : `R$ ${l.pago.toFixed(2)}`}</td>
                                  <td className="py-2 pr-3 text-right text-red-700">{l.pacote ? '—' : `R$ ${l.emAberto.toFixed(2)}`}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {relatorioAulasDetalhesTodos.length === 0 ? (
                    <p className="text-xs text-slate-400">Nenhum aluno encontrado.</p>
                  ) : (
                    relatorioAulasDetalhesTodos.map((d) => (
                      <section key={d.item.id} className={relatorioAlunoFiltro ? '' : 'border-t border-slate-200 pt-5'}>
                        {renderDetalheAluno(d)}
                      </section>
                    ))
                  )}
                </div>
              )}

              {abaRelatorio === 'alunos' && (
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wide text-slate-700 mb-3">Geral de Alunos</h3>
                  {relatorioGeralAlunos.length === 0 ? (
                    <p className="text-xs text-slate-400">Nenhum aluno encontrado.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="text-left text-slate-500 border-b border-slate-200">
                            <th className="py-2 pr-3">Nome</th>
                            <th className="py-2 pr-3">Polo</th>
                            <th className="py-2 pr-3">Instrumento</th>
                            <th className="py-2 pr-3">Dia</th>
                            <th className="py-2 pr-3">Horário</th>
                            <th className="py-2 pr-3">Tipo</th>
                            <th className="py-2 pr-3">Pago</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {relatorioGeralAlunos.map((l) => (
                            <tr key={l.id}>
                              <td className="py-2 pr-3 font-semibold text-slate-800">{l.nome}</td>
                              <td className="py-2 pr-3 text-slate-500">{l.polo}</td>
                              <td className="py-2 pr-3 text-slate-500 capitalize">{l.instrumento}</td>
                              <td className="py-2 pr-3 text-slate-500">{l.dia}</td>
                              <td className="py-2 pr-3 text-slate-500">{l.horario}</td>
                              <td className="py-2 pr-3 text-slate-500">{l.tipoPagamento}</td>
                              <td className="py-2 pr-3">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${l.pago === 'Sim' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>{l.pago}</span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {abaAtiva === 'materiais' && (
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 max-w-3xl mx-auto">
            <h2 className="text-xl font-bold text-slate-800 mb-1 flex items-center gap-2">
              <Upload className="w-6 h-6 text-emerald-600" /> Materiais e Vídeos de Estudo
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Cole aqui o link de um material (TeraBox, Google Drive, YouTube, ou qualquer link que abra direto) —
              ele aparece pro aluno no Portal, filtrado pelo instrumento dele.
            </p>

            {erroMaterial && (
              <div className="mb-4 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{erroMaterial}</span>
              </div>
            )}

            <form onSubmit={adicionarMaterial} className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-lg border border-slate-200 mb-6">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Título</label>
                <input
                  type="text"
                  value={novoMaterial.titulo}
                  onChange={(e) => setNovoMaterial({ ...novoMaterial, titulo: e.target.value })}
                  placeholder="Ex: Acordes Básicos C, D, G"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Tipo</label>
                <select
                  value={novoMaterial.tipo}
                  onChange={(e) => setNovoMaterial({ ...novoMaterial, tipo: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="PDF">PDF</option>
                  <option value="Vídeo">Vídeo</option>
                  <option value="Link">Link</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Instrumento</label>
                <select
                  value={novoMaterial.instrumento}
                  onChange={(e) => setNovoMaterial({ ...novoMaterial, instrumento: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="todos">Todos os instrumentos</option>
                  {INSTRUMENTOS.map((inst) => (
                    <option key={inst.id} value={inst.id}>Só {nomeInstrumento(inst.id, INSTRUMENTOS)}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Link</label>
                <input
                  type="text"
                  value={novoMaterial.link}
                  onChange={(e) => setNovoMaterial({ ...novoMaterial, link: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={salvandoMaterial}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition shadow-sm disabled:opacity-60"
                >
                  {salvandoMaterial ? 'Salvando...' : 'Adicionar Material'}
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {materiaisCadastrados.map((mat) => (
                <div key={mat.id} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-800 truncate">{mat.titulo}</p>
                    <p className="text-xs text-slate-500">
                      {mat.tipo} · {mat.instrumento === 'todos' ? 'Todos os instrumentos' : nomeInstrumento(mat.instrumento, INSTRUMENTOS)}
                    </p>
                    <a href={mat.link} target="_blank" rel="noreferrer" className="text-xs text-emerald-600 hover:underline break-all">{mat.link}</a>
                  </div>
                  <button
                    onClick={() => removerMaterial(mat.id)}
                    className="bg-red-50 hover:bg-red-100 text-red-600 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remover
                  </button>
                </div>
              ))}
              {materiaisCadastrados.length === 0 && (
                <div className="text-center py-8 bg-slate-50 rounded-lg border border-dashed border-slate-300">
                  <Upload className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="text-slate-500 font-medium text-sm">Nenhum material cadastrado ainda.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {abaAtiva === 'configuracoes' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch max-w-6xl mx-auto">
          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 h-full flex flex-col">
            <h2 className="text-lg font-bold text-slate-800 mb-1 flex items-center gap-2">
              <Settings className="w-5 h-5 text-emerald-600 shrink-0" /> Configurações — Cadastro do Proprietário
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Esses dados passam a aparecer no rodapé de todo recibo de pagamento gerado (aba Pagamentos e
              Portal da Igreja), identificando quem está emitindo o recibo — útil pra controle fiscal.
            </p>

            {mensagemProprietario && (
              <div className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-700 p-3 rounded-lg text-xs flex items-center gap-2">
                <CheckCircle className="w-4 h-4 shrink-0" />
                <span>{mensagemProprietario}</span>
              </div>
            )}

            <form onSubmit={salvarProprietario} className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Nome completo (ou razão social)</label>
                <input
                  type="text"
                  value={formProprietario.nome}
                  onChange={(e) => setFormProprietario({ ...formProprietario, nome: e.target.value })}
                  placeholder="Ex: Daniel Basílio"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">CPF (ou CNPJ)</label>
                <input
                  type="text"
                  value={formProprietario.cpf}
                  onChange={(e) => setFormProprietario({ ...formProprietario, cpf: e.target.value })}
                  placeholder="000.000.000-00"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Endereço completo</label>
                <textarea
                  value={formProprietario.endereco}
                  onChange={(e) => setFormProprietario({ ...formProprietario, endereco: e.target.value })}
                  placeholder="Rua, número, bairro, cidade - UF, CEP"
                  rows={2}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition resize-none"
                />
              </div>
              <button
                type="submit"
                disabled={salvandoProprietario}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition shadow-sm disabled:opacity-60"
              >
                {salvandoProprietario ? 'Salvando...' : 'Salvar Dados'}
              </button>
            </form>
          </div>

          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 h-full flex flex-col">
            <button
              type="button"
              onClick={() => setInstrumentosAberto(!instrumentosAberto)}
              className="w-full flex items-center justify-between gap-3 text-left"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Guitar className="w-5 h-5 text-emerald-600 shrink-0" />
                <span className="min-w-0">
                  <span className="text-lg font-bold text-slate-800 block truncate">Tipos de Instrumento</span>
                  <span className="text-xs text-slate-400 block">{INSTRUMENTOS.length} tipo(s) cadastrado(s)</span>
                </span>
              </span>
              <ChevronDown className={`w-5 h-5 text-slate-400 shrink-0 transition-transform ${instrumentosAberto ? 'rotate-180' : ''}`} />
            </button>

            {instrumentosAberto && (
              <div className="mt-4 pt-4 border-t border-slate-100">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
                  <p className="text-xs text-slate-500">Adicione, renomeie ou remova os tipos de instrumento disponíveis pra dar aula (ex: Violão, Bateria, Guitarra...).</p>
                  <button
                    onClick={restaurarInstrumentosPadrao}
                    className="text-xs font-semibold text-emerald-700 border border-emerald-200 px-3 py-2 rounded-xl hover:bg-emerald-50 transition shrink-0"
                  >
                    Restaurar tipos padrão
                  </button>
                </div>

                {erroInstrumento && (
                  <div className="mb-4 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{erroInstrumento}</span>
                  </div>
                )}

                <form onSubmit={adicionarInstrumento} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end bg-slate-50 p-4 rounded-xl border border-slate-200 mb-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Nome do Instrumento</label>
                    <input
                      type="text"
                      value={novoInstrumento.nome}
                      onChange={(e) => setNovoInstrumento({ nome: e.target.value })}
                      placeholder="Ex: Ukulele"
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition"
                    />
                  </div>
                  <div>
                    <button
                      type="submit"
                      disabled={salvandoInstrumento}
                      className="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition shadow-sm disabled:opacity-60"
                    >
                      {salvandoInstrumento ? 'Salvando...' : 'Adicionar'}
                    </button>
                  </div>
                </form>

                <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                  {INSTRUMENTOS.map((inst) => (
                    <div key={inst.id} className={editandoInstrumento?.id === inst.id ? 'px-4 py-3 bg-slate-50' : 'px-4 py-3'}>
                      {editandoInstrumento?.id === inst.id ? (
                        <form onSubmit={salvarEdicaoInstrumento} className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                          <input
                            type="text"
                            value={editandoInstrumento.nome}
                            onChange={(e) => setEditandoInstrumento({ ...editandoInstrumento, nome: e.target.value })}
                            className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition sm:col-span-2"
                          />
                          <div className="flex gap-2">
                            <button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 rounded-xl text-xs font-semibold transition">Salvar</button>
                            <button type="button" onClick={cancelarEdicaoInstrumento} className="bg-slate-200 hover:bg-slate-300 text-slate-700 px-3 py-2 rounded-xl text-xs font-semibold transition">Cancelar</button>
                          </div>
                        </form>
                      ) : (
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center shrink-0">
                              <inst.Icone className="w-4 h-4 text-emerald-600" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-slate-800 truncate">{nomeInstrumento(inst.id, INSTRUMENTOS)}</p>
                              <p className="text-xs text-slate-400">
                                {turmasCadastradas.filter(t => t.instrumento === inst.id).length} turma(s) cadastrada(s)
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => iniciarEdicaoInstrumento(inst)}
                              title="Editar"
                              className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-700 flex items-center justify-center transition"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => removerInstrumento(inst)}
                              title="Remover"
                              className="w-8 h-8 rounded-lg hover:bg-red-50 text-red-400 hover:text-red-600 flex items-center justify-center transition"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 h-full flex flex-col">
            <div className="mb-4 pb-4 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <Download className="w-5 h-5 text-emerald-600 shrink-0" /> Backup de Dados
              </h2>
              <p className="text-xs text-slate-500 mt-1">Baixe uma cópia de segurança de tudo que está cadastrado, ou restaure um backup anterior.</p>
            </div>

            {mensagemImportacao && (
              <div className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-900 p-3 rounded-lg text-xs flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{mensagemImportacao}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={fazerBackup}
                title="Baixa um arquivo com tudo que está cadastrado agora — alunos, turmas e polos"
                className="flex-1 bg-slate-700 hover:bg-slate-800 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition flex items-center justify-center gap-2 shadow-sm"
              >
                <Download className="w-4 h-4" /> Baixar Backup
              </button>
              <label className="flex-1 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 px-4 py-2.5 rounded-xl text-sm font-medium cursor-pointer transition flex items-center justify-center gap-2">
                <Upload className="w-4 h-4" /> Restaurar Backup (.json)
                <input type="file" accept=".json" onChange={handleImportarBackup} className="hidden" />
              </label>
            </div>
            <p className="text-[11px] text-slate-400 mt-3">Restaurar substitui TODOS os alunos, turmas e polos atuais pelos dados do arquivo selecionado.</p>
          </div>
          </div>
        )}

        {abaAtiva === 'novo' && (
          <div className="bg-white p-6 sm:p-8 rounded-xl shadow-sm border border-slate-200 max-w-3xl mx-auto">
            <h2 className="text-xl font-bold text-slate-800 mb-6 pb-4 border-b border-slate-100 flex items-center gap-2">
              <Calendar className="w-6 h-6 text-emerald-600" /> Cadastro e Agendamento
            </h2>

            {mensagemSucesso && (
              <div className="mb-6 bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 rounded-lg text-sm flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>{mensagemSucesso}</span>
              </div>
            )}

            {erroAgendamento && (
              <div className="mb-6 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-sm flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <span>{erroAgendamento}</span>
              </div>
            )}

            <form onSubmit={handleAgendar} className="space-y-8">

              {/* Passo 1: Polo */}
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
                  <span className="bg-emerald-600 text-white w-5 h-5 rounded-full inline-flex items-center justify-center text-xs">1</span>
                  Selecione o Polo de Ensino
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {LOCALIZACOES.map((local) => (
                    <div
                      key={local.id}
                      onClick={() => { setPoloSelecionado(local.id); setInstrumentoSelecionado(''); setVagaSelecionada(''); }}
                      className={`cursor-pointer rounded-lg border-2 p-4 flex flex-col items-center text-center transition-all ${poloSelecionado === local.id ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-sm' : 'border-slate-200 hover:border-emerald-300 text-slate-600'}`}
                    >
                      <MapPin className={`w-6 h-6 mb-1 ${poloSelecionado === local.id ? 'text-emerald-600' : 'text-slate-400'}`} />
                      <span className="font-bold text-sm">{local.nome}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Passo 2: Instrumento */}
              {poloSelecionado && (
                <div>
                  <label className="block text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
                    <span className="bg-emerald-600 text-white w-5 h-5 rounded-full inline-flex items-center justify-center text-xs">2</span>
                    Turma / Instrumento
                  </label>
                  <div className={`grid grid-cols-1 gap-3 ${instrumentosDoPolo.length >= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
                    {instrumentosDoPolo.map((inst) => (
                      <div
                        key={inst.id}
                        onClick={() => { setInstrumentoSelecionado(inst.id); setVagaSelecionada(''); }}
                        className={`cursor-pointer rounded-lg border-2 p-4 flex flex-col items-center transition-all ${instrumentoSelecionado === inst.id ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-sm' : 'border-slate-200 hover:border-emerald-300 text-slate-600'}`}
                      >
                        <inst.Icone className="w-6 h-6" />
                        <span className="mt-1 font-bold text-sm">{inst.nome}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Passo 3: Dia e horário */}
              {poloSelecionado && instrumentoSelecionado && (
                <div>
                  <label className="block text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
                    <span className="bg-emerald-600 text-white w-5 h-5 rounded-full inline-flex items-center justify-center text-xs">3</span>
                    Escolha o Dia e Horário Disponível
                  </label>
                  <div className="space-y-4">
                    {Object.keys(vagasPorDia).map((dia) => (
                      <div key={dia} className="border border-slate-200 rounded-lg overflow-hidden">
                        <div className="bg-slate-50 px-4 py-2 text-sm font-bold text-slate-700 border-b border-slate-200 flex justify-between items-center">
                          {dia}
                          {dia.includes('Quinzenal') && (
                            <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full uppercase tracking-wide">A cada 15 dias</span>
                          )}
                        </div>
                        <div className="p-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                          {vagasPorDia[dia].map((vaga) => (
                            <button
                              key={vaga.id}
                              type="button"
                              disabled={vaga.ocupada}
                              onClick={() => setVagaSelecionada(vaga.id)}
                              className={`py-2 px-2 rounded-md text-xs font-medium flex flex-col items-center border transition-all
                                ${vaga.ocupada ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed' :
                                  vagaSelecionada === vaga.id ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm' :
                                  'bg-white text-slate-700 border-slate-300 hover:border-emerald-500 hover:text-emerald-700'}`}
                            >
                              <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {vaga.horarioLabel}</span>
                              {vaga.ocupada && <span className="mt-0.5 text-[10px] font-bold text-red-400">Reservado</span>}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Passo 4: Dados do aluno */}
              {vagaSelecionada && (
                <div className="bg-slate-50 p-5 rounded-lg border border-slate-200">
                  <label className="block text-sm font-bold text-slate-800 mb-4 flex items-center gap-2">
                    <span className="bg-emerald-600 text-white w-5 h-5 rounded-full inline-flex items-center justify-center text-xs">4</span>
                    Dados do Aluno
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Nome Completo</label>
                      <input
                        type="text"
                        required
                        value={dadosAluno.nome}
                        onChange={(e) => setDadosAluno({ ...dadosAluno, nome: e.target.value })}
                        placeholder="Ex: João da Silva"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Telefone / WhatsApp</label>
                      <input
                        type="text"
                        value={dadosAluno.telefone}
                        onChange={(e) => setDadosAluno({ ...dadosAluno, telefone: e.target.value })}
                        placeholder="(35) 99999-9999"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">E-mail</label>
                      <input
                        type="email"
                        required
                        value={dadosAluno.email}
                        onChange={(e) => setDadosAluno({ ...dadosAluno, email: e.target.value })}
                        placeholder="joao@email.com"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Senha de Acesso (Portal do Aluno)</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={dadosAluno.senha}
                        onChange={(e) => setDadosAluno({ ...dadosAluno, senha: e.target.value })}
                        placeholder="Mínimo 6 caracteres"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 mt-3">
                    Já tem cadastro? Usa o mesmo e-mail e senha aqui pra agendar outra aula na mesma conta.
                  </p>
                </div>
              )}

              <div className="pt-2 flex gap-3">
                {vagaSelecionada && (
                  <button
                    type="submit"
                    disabled={salvandoAgendamento}
                    className="flex-1 bg-emerald-600 text-white font-bold py-2.5 rounded-lg text-sm hover:bg-emerald-700 transition shadow-sm disabled:opacity-60"
                  >
                    {salvandoAgendamento ? 'Agendando...' : 'Confirmar Vaga e Agendar'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAbaAtiva(souAdmin ? 'gerenciar' : 'painel')}
                  className="px-4 py-2.5 border border-slate-300 text-slate-600 font-medium rounded-lg text-sm hover:bg-slate-50 transition"
                >
                  Voltar
                </button>
              </div>
            </form>
          </div>
        )}

        {abaAtiva === 'loginAluno' && (
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 max-w-sm mx-auto">
            <h2 className="text-lg font-bold text-slate-800 mb-2 flex items-center gap-2">
              <LogIn className="w-5 h-5 text-emerald-600" /> Portal do Aluno
            </h2>
            <p className="text-xs text-slate-500 mb-4">Entre com o e-mail e senha que você criou no cadastro.</p>

            {erroLoginAluno && (
              <div className="mb-4 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{erroLoginAluno}</span>
              </div>
            )}
            {mensagemResetSenha && (
              <div className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-700 p-3 rounded-lg text-xs flex items-center gap-2">
                <CheckCircle className="w-4 h-4 shrink-0" />
                <span>{mensagemResetSenha}</span>
              </div>
            )}

            <form onSubmit={fazerLoginAluno} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">E-mail</label>
                <input
                  type="email"
                  required
                  value={emailAluno}
                  onChange={(e) => setEmailAluno(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Senha</label>
                <input
                  type="password"
                  required
                  value={senhaAluno}
                  onChange={(e) => setSenhaAluno(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => enviarResetSenha(emailAluno, setErroLoginAluno)}
                  className="mt-1.5 text-xs text-emerald-700 hover:text-emerald-800 font-medium underline underline-offset-2"
                >
                  Esqueci minha senha
                </button>
              </div>
              <div className="pt-2 flex flex-col gap-2">
                <button
                  type="submit"
                  className="w-full bg-emerald-600 text-white font-medium py-2 rounded-lg text-sm hover:bg-emerald-700 transition shadow-sm"
                >
                  Acessar Meu Portal
                </button>
                <button
                  type="button"
                  onClick={() => setAbaAtiva('novo')}
                  className="w-full px-3 py-2 border border-slate-300 text-slate-600 font-medium rounded-lg text-sm hover:bg-slate-50 transition text-center"
                >
                  Ainda não tenho cadastro
                </button>
              </div>
            </form>
          </div>
        )}

        {abaAtiva === 'loginIgreja' && (
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 max-w-sm mx-auto">
            <h2 className="text-lg font-bold text-slate-800 mb-2 flex items-center gap-2">
              <LogIn className="w-5 h-5 text-emerald-600" /> Portal da Igreja
            </h2>
            <p className="text-xs text-slate-500 mb-4">Entre com o e-mail e a senha que a coordenação criou pra sua igreja.</p>

            {erroLoginIgreja && (
              <div className="mb-4 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{erroLoginIgreja}</span>
              </div>
            )}
            {mensagemResetSenha && (
              <div className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-700 p-3 rounded-lg text-xs flex items-center gap-2">
                <CheckCircle className="w-4 h-4 shrink-0" />
                <span>{mensagemResetSenha}</span>
              </div>
            )}

            <form onSubmit={fazerLoginIgreja} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">E-mail</label>
                <input
                  type="email"
                  required
                  value={emailIgreja}
                  onChange={(e) => setEmailIgreja(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Senha</label>
                <input
                  type="password"
                  required
                  value={senhaIgreja}
                  onChange={(e) => setSenhaIgreja(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => enviarResetSenha(emailIgreja, setErroLoginIgreja)}
                  className="mt-1.5 text-xs text-emerald-700 hover:text-emerald-800 font-medium underline underline-offset-2"
                >
                  Esqueci minha senha
                </button>
              </div>
              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full bg-emerald-600 text-white font-medium py-2 rounded-lg text-sm hover:bg-emerald-700 transition shadow-sm"
                >
                  Acessar Portal da Igreja
                </button>
              </div>
              <p className="text-[11px] text-slate-400 text-center">
                Ainda não tem acesso? Fale com a coordenação do Acordes de Davi.
              </p>
            </form>
          </div>
        )}

        {abaAtiva === 'portal' && (
          souAluno ? (
            <div className="max-w-5xl mx-auto space-y-6">
              <div className="bg-white p-6 rounded-xl shadow-sm border-l-4 border-emerald-500 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">
                    Olá, {saudacaoPortal}!
                  </h2>
                  <p className="text-sm text-slate-500 mt-1">{usuario.email}</p>
                </div>
                <button
                  onClick={fazerLogout}
                  className="px-4 py-2 text-sm font-bold text-red-600 border border-red-200 rounded-lg hover:bg-red-50 transition w-full sm:w-auto"
                >
                  Sair da Conta
                </button>
              </div>

              {meusAgendamentos.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-xl border border-dashed border-slate-300 p-6">
                  <Calendar className="w-12 h-12 text-slate-300 mx-auto mb-2" />
                  <p className="text-slate-500 font-medium">Você ainda não tem nenhuma aula agendada.</p>
                  <button
                    onClick={() => setAbaAtiva('novo')}
                    className="mt-4 inline-flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 transition"
                  >
                    Agendar Aula
                  </button>
                </div>
              ) : (
                <>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-1 space-y-4">
                    {meusAgendamentos.map((item) => (
                      <div key={item.id} className="bg-emerald-800 text-white rounded-xl shadow-sm p-5">
                        {loginCompartilhado && (
                          <p className="text-sm font-bold text-white mb-1">{item.nome}</p>
                        )}
                        <div className="flex items-center text-emerald-200 mb-1 gap-2 text-xs font-semibold uppercase tracking-wide">
                          <MapPin className="w-4 h-4" /> {LOCALIZACOES.find(l => l.id === item.local)?.nome}
                        </div>
                        <h3 className="text-lg font-bold leading-tight capitalize">{item.instrumento} — {diaDoAgendamento(item) || 'Horário a combinar'}</h3>
                        <div className="mt-3 bg-emerald-900/40 rounded-lg p-3 flex items-center gap-2">
                          <Clock className="w-5 h-5 text-emerald-300" />
                          <span className="font-bold">{item.horarioLabel || item.horario || 'A combinar'}</span>
                        </div>
                        {proximaDataAula(item) && (
                          <p className="text-xs text-emerald-200 mt-2 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" />
                            Próxima aula: <span className="font-semibold text-white">{paraDataLocal(proximaDataAula(item)).toLocaleDateString('pt-BR')}</span>
                          </p>
                        )}
                        <p className="text-xs text-emerald-200 mt-3">
                          {item.pago ? 'Pagamento em dia.' : 'Pagamento pendente — fale com a coordenação.'}
                        </p>

                        {!item.pago && (
                          item.valorCombinado ? (
                            <button
                              onClick={() => pagarComPix(item)}
                              disabled={gerandoPix}
                              className="mt-3 w-full bg-white hover:bg-emerald-50 disabled:opacity-60 text-emerald-800 px-3 py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5"
                            >
                              <DollarSign className="w-3.5 h-3.5" />
                              {gerandoPix && pixEmAndamento !== item.id ? 'Gerando Pix...' : `Pagar ${formatarBRL(item.valorCombinado)} com Pix`}
                            </button>
                          ) : (
                            <p className="text-[11px] text-emerald-300 mt-3 italic">Aguardando a coordenação combinar o valor do pagamento.</p>
                          )
                        )}
                      </div>
                    ))}

                    {erroPix && (
                      <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>{erroPix}</span>
                      </div>
                    )}

                    {dadosPix && (
                      <div className="bg-white border-4 border-double border-emerald-700 rounded-2xl p-6 text-center shadow-xl">
                        <h3 className="text-base font-bold text-emerald-900 mb-1">Pagamento via Pix</h3>
                        <p className="text-xs text-slate-500 mb-4">Escaneie o QR Code ou copie o código no app do seu banco.</p>
                        {dadosPix.qrCodeBase64 && (
                          <img
                            src={`data:image/png;base64,${dadosPix.qrCodeBase64}`}
                            alt="QR Code Pix"
                            className="mx-auto mb-4 w-48 h-48 rounded-lg border border-slate-200"
                          />
                        )}
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(dadosPix.qrCode || '').then(() => {
                              setMensagemSucesso('Código Pix copiado!');
                              setTimeout(() => setMensagemSucesso(''), 3000);
                            }).catch(() => {
                              setMensagemSucesso('Não foi possível copiar automaticamente — copie o código manualmente.');
                              setTimeout(() => setMensagemSucesso(''), 4000);
                            });
                          }}
                          className="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-xs font-bold transition mb-2"
                        >
                          Copiar código Pix
                        </button>
                        <button
                          onClick={() => { setDadosPix(null); setPixEmAndamento(null); }}
                          className="w-full text-xs text-slate-500 hover:text-slate-700 transition"
                        >
                          Cancelar
                        </button>
                        <p className="text-[11px] text-slate-400 mt-4">
                          A confirmação é automática — assim que o pagamento cair, essa tela fecha sozinha e o status muda pra "Pagamento em dia".
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-2 bg-white rounded-xl shadow-sm p-6 border border-slate-200">
                    <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                      <BookOpen className="w-5 h-5 text-emerald-600" /> Material Didático (Prática em Casa)
                    </h3>
                    <div className="space-y-3">
                      {materiaisCadastrados
                        .filter((mat) => mat.instrumento === 'todos' || meusInstrumentos.has(mat.instrumento))
                        .map((mat) => (
                          <a
                            key={mat.id}
                            href={mat.link}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50 transition"
                          >
                            <div>
                              <p className="text-sm font-bold text-slate-800">{mat.titulo}</p>
                              <p className="text-xs text-slate-500 uppercase tracking-wide">{mat.tipo}</p>
                            </div>
                            <span className="text-xs font-semibold text-emerald-700 border border-emerald-200 bg-white px-3 py-1.5 rounded-lg">Abrir</span>
                          </a>
                        ))}
                    </div>
                    {materiaisCadastrados.filter((mat) => mat.instrumento === 'todos' || meusInstrumentos.has(mat.instrumento)).length === 0 && (
                      <p className="text-xs text-slate-400 mt-4">
                        Nenhum material disponível ainda — a coordenação ainda vai subir o conteúdo aqui.
                      </p>
                    )}
                  </div>

                  <div className="lg:col-span-3 bg-white rounded-xl shadow-sm p-6 border border-slate-200">
                    <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                      <CheckSquare className="w-5 h-5 text-emerald-600" /> Histórico de Frequência
                    </h3>
                    {(() => {
                      const meusIds = new Set(meusAgendamentos.map((item) => item.id));
                      const minhasPresencas = presencasCadastradas
                        .filter((p) => meusIds.has(p.agendamentoId))
                        .sort((a, b) => (a.data < b.data ? 1 : -1));
                      if (minhasPresencas.length === 0) {
                        return <p className="text-xs text-slate-400">Nenhuma chamada registrada ainda.</p>;
                      }
                      return (
                        <div className="space-y-2">
                          {minhasPresencas.map((p) => (
                            <div key={p.id} className="flex items-center justify-between p-2.5 rounded-lg border border-slate-100 bg-slate-50 text-sm">
                              <span className="text-slate-700 font-medium">{formatarDataCalendario(p.data)}</span>
                              <span className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 ${p.presente ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                                {p.presente ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                                {p.presente ? 'PRESENTE' : 'FALTOU'}
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="lg:col-span-3 bg-white rounded-xl shadow-sm p-6 border border-slate-200">
                    <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                      <Award className="w-5 h-5 text-emerald-600" /> Avaliações de Desempenho
                    </h3>
                    {(() => {
                      const meusIds = new Set(meusAgendamentos.map((item) => item.id));
                      const minhasAvaliacoes = avaliacoesCadastradas
                        .filter((a) => meusIds.has(a.agendamentoId))
                        .sort((a, b) => (a.data < b.data ? 1 : -1));
                      if (minhasAvaliacoes.length === 0) {
                        return <p className="text-xs text-slate-400">A coordenação ainda não deixou nenhuma avaliação por aqui.</p>;
                      }
                      return (
                        <div className="space-y-3">
                          {minhasAvaliacoes.map((a) => (
                            <div key={a.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                              <p className="text-xs font-semibold text-emerald-700 mb-1">{formatarDataCalendario(a.data)}</p>
                              <p className="text-sm text-slate-700 whitespace-pre-wrap">{a.texto}</p>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {(() => {
                  const integrantes = LOCALIZACOES.find(l => l.id === meusAgendamentos[0]?.local)?.integrantesBanda || [];
                  if (integrantes.length === 0) return null;
                  return (
                    <div className="bg-white rounded-xl shadow-sm p-6 border border-slate-200">
                      <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                        <Users className="w-5 h-5 text-emerald-600" /> Integrantes da Banda
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {integrantes.map((integrante) => (
                          <div key={integrante.id} className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50">
                            <span className="text-sm font-medium text-slate-700">{integrante.nome}</span>
                            <span className="text-xs font-semibold uppercase text-emerald-700">{integrante.funcao}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
                </>
              )}
            </div>
          ) : (
            <div className="text-center py-12 bg-white rounded-xl border border-dashed border-slate-300 p-6 max-w-md mx-auto">
              <User className="w-12 h-12 text-slate-300 mx-auto mb-2" />
              <p className="text-slate-500 font-medium">Faça login pra ver seu portal.</p>
              <button
                onClick={() => setAbaAtiva('loginAluno')}
                className="mt-4 inline-flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 transition"
              >
                Entrar
              </button>
            </div>
          )
        )}

        {abaAtiva === 'portalIgreja' && (
          souIgreja ? (
            minhaIgreja ? (
              <div className="max-w-5xl mx-auto space-y-6">
                <div className="bg-white p-6 rounded-xl shadow-sm border-l-4 border-emerald-500 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-slate-800">Olá, {minhaIgreja.nome}!</h2>
                    <p className="text-sm text-slate-500 mt-1">
                      Polo: {LOCALIZACOES.find(l => l.id === minhaIgreja.poloId)?.nome || 'Polo não encontrado'}
                      {minhaIgreja.responsavel ? ` · ${minhaIgreja.responsavel}` : ''}
                    </p>
                  </div>
                  <button
                    onClick={fazerLogout}
                    className="px-4 py-2 text-sm font-bold text-red-600 border border-red-200 rounded-lg hover:bg-red-50 transition w-full sm:w-auto"
                  >
                    Sair da Conta
                  </button>
                </div>

                <div className="bg-white rounded-xl shadow-sm p-6 border border-slate-200">
                  <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                    <DollarSign className="w-5 h-5 text-emerald-600" /> Pagamento do Pacote
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                    <div>
                      <p className="text-[10px] font-semibold text-slate-500 uppercase">Valor combinado</p>
                      <p className="text-sm font-bold text-slate-800">{minhaIgreja.valorCombinado ? formatarBRL(minhaIgreja.valorCombinado) : 'A combinar'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold text-slate-500 uppercase">Forma</p>
                      <p className="text-sm font-bold text-slate-800 capitalize">{minhaIgreja.formaPagamento || 'Pix'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold text-slate-500 uppercase">Data do pagamento</p>
                      <p className="text-sm font-bold text-slate-800">{minhaIgreja.dataPagamento ? new Date(minhaIgreja.dataPagamento + 'T00:00:00').toLocaleDateString('pt-BR') : '-'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold text-slate-500 uppercase">Status</p>
                      <span className={`inline-block mt-0.5 px-2.5 py-1 rounded-full text-[10px] font-bold ${minhaIgreja.pago ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                        {minhaIgreja.pago ? 'PAGO ✓' : 'PENDENTE ✕'}
                      </span>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold text-slate-500 uppercase">
                        {minhaIgreja.pago ? 'Próximo vencimento' : 'Vencimento'}
                      </p>
                      <p className="text-sm font-bold text-slate-800">
                        {proximoVencimentoIgreja(minhaIgreja)
                          ? paraDataLocal(proximoVencimentoIgreja(minhaIgreja)).toLocaleDateString('pt-BR')
                          : 'A combinar'}
                      </p>
                    </div>
                  </div>

                  {!minhaIgreja.pago && (
                    minhaIgreja.valorCombinado ? (
                      <button
                        onClick={() => gerarPixIgreja(minhaIgreja)}
                        disabled={gerandoPixIgreja}
                        className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-3 py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5"
                      >
                        <DollarSign className="w-3.5 h-3.5" />
                        {gerandoPixIgreja ? 'Gerando Pix...' : `Pagar ${formatarBRL(minhaIgreja.valorCombinado)} com Pix`}
                      </button>
                    ) : (
                      <p className="text-xs text-slate-400 italic">Aguardando a coordenação combinar o valor do pacote.</p>
                    )
                  )}

                  {erroPixIgreja && (
                    <div className="mt-3 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{erroPixIgreja}</span>
                    </div>
                  )}

                  {dadosPixIgreja && (
                    <div className="mt-4 bg-white border-4 border-double border-emerald-700 rounded-2xl p-6 text-center shadow-xl max-w-sm mx-auto">
                      <h3 className="text-base font-bold text-emerald-900 mb-1">Pagamento via Pix</h3>
                      <p className="text-xs text-slate-500 mb-4">Escaneie o QR Code ou copie o código no app do banco.</p>
                      {dadosPixIgreja.qrCodeBase64 && (
                        <img
                          src={`data:image/png;base64,${dadosPixIgreja.qrCodeBase64}`}
                          alt="QR Code Pix"
                          className="mx-auto mb-4 w-48 h-48 rounded-lg border border-slate-200"
                        />
                      )}
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(dadosPixIgreja.qrCode || '').then(() => {
                            setMensagemSucesso('Código Pix copiado!');
                            setTimeout(() => setMensagemSucesso(''), 3000);
                          }).catch(() => {
                            setMensagemSucesso('Não foi possível copiar automaticamente — copie o código manualmente.');
                            setTimeout(() => setMensagemSucesso(''), 4000);
                          });
                        }}
                        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-xs font-bold transition mb-2"
                      >
                        Copiar código Pix
                      </button>
                      <button
                        onClick={() => { setDadosPixIgreja(null); setIgrejaComPixAberto(null); }}
                        className="w-full text-xs text-slate-500 hover:text-slate-700 transition"
                      >
                        Cancelar
                      </button>
                      <p className="text-[11px] text-slate-400 mt-4">
                        A confirmação é automática — assim que o pagamento cair, essa tela atualiza sozinha.
                      </p>
                    </div>
                  )}

                  {minhaIgreja.dataPagamento && (
                    <button
                      onClick={() => abrirReciboIgreja(minhaIgreja)}
                      className="mt-3 w-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5"
                    >
                      <Printer className="w-3.5 h-3.5" /> Gerar Recibo (em nome da igreja)
                    </button>
                  )}
                </div>

                {(() => {
                  const integrantes = LOCALIZACOES.find(l => l.id === minhaIgreja.poloId)?.integrantesBanda || [];
                  if (integrantes.length === 0) return null;
                  return (
                    <div className="bg-white rounded-xl shadow-sm p-6 border border-slate-200">
                      <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                        <Users className="w-5 h-5 text-emerald-600" /> Integrantes da Banda
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {integrantes.map((integrante) => (
                          <div key={integrante.id} className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50">
                            <span className="text-sm font-medium text-slate-700">{integrante.nome}</span>
                            <span className="text-xs font-semibold uppercase text-emerald-700">{integrante.funcao}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <div className="bg-white rounded-xl shadow-sm p-6 border border-slate-200">
                  <h3 className="text-lg font-bold text-slate-800 mb-1 flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Users className="w-5 h-5 text-emerald-600" /> Alunos do seu polo
                  </h3>
                  <p className="text-xs text-slate-500 mb-4">
                    {meusAlunosIgreja.length} aluno(s) — clique num aluno pra ver o histórico de frequência e as avaliações de desempenho.
                  </p>
                  {meusAlunosIgreja.length === 0 ? (
                    <p className="text-sm text-slate-400 text-center py-6">Nenhum aluno registrado nesse polo ainda.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase bg-slate-50">
                            <th className="p-3">Aluno</th>
                            <th className="p-3">Instrumento</th>
                            <th className="p-3 text-center">Próxima aula</th>
                            <th className="p-3 text-center">Última aula</th>
                            <th className="p-3 text-center">Detalhes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm">
                          {meusAlunosIgreja.map((item) => {
                            const presencasDoAluno = presencasCadastradas
                              .filter((p) => p.agendamentoId === item.id)
                              .sort((a, b) => (a.data < b.data ? 1 : -1));
                            const avaliacoesDoAluno = avaliacoesCadastradas
                              .filter((a) => a.agendamentoId === item.id)
                              .sort((a, b) => (a.data < b.data ? 1 : -1));
                            const ultimaPresenca = presencasDoAluno[0];
                            const expandido = igrejaAlunoExpandido === item.id;
                            return (
                              <React.Fragment key={item.id}>
                                <tr
                                  onClick={() => setIgrejaAlunoExpandido(expandido ? null : item.id)}
                                  className="hover:bg-slate-50 transition cursor-pointer"
                                >
                                  <td className="p-3 font-bold text-slate-800">{item.nome}</td>
                                  <td className="p-3 text-xs text-slate-600 capitalize">{item.instrumento}</td>
                                  <td className="p-3 text-center">
                                    {proximaDataAula(item) ? (
                                      <span className="px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-700">
                                        <Calendar className="w-3.5 h-3.5" />
                                        {paraDataLocal(proximaDataAula(item)).toLocaleDateString('pt-BR')}
                                      </span>
                                    ) : (
                                      <span className="px-3 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-500">A combinar</span>
                                    )}
                                  </td>
                                  <td className="p-3 text-center">
                                    {ultimaPresenca ? (
                                      <span className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 ${ultimaPresenca.presente ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                                        {ultimaPresenca.presente ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                                        {formatarDataCalendario(ultimaPresenca.data)}
                                      </span>
                                    ) : (
                                      <span className="px-3 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-500">Sem chamada ainda</span>
                                    )}
                                  </td>
                                  <td className="p-3 text-center text-xs text-emerald-600 font-semibold whitespace-nowrap">
                                    {expandido ? 'Ocultar ▲' : 'Ver detalhes ▾'}
                                  </td>
                                </tr>
                                {expandido && (
                                  <tr>
                                    <td colSpan={5} className="p-4 bg-slate-50">
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                          <p className="text-xs font-bold text-slate-600 uppercase mb-2">Histórico de Frequência</p>
                                          {presencasDoAluno.length === 0 ? (
                                            <p className="text-xs text-slate-400">Nenhuma chamada registrada ainda.</p>
                                          ) : (
                                            <div className="space-y-1.5 max-h-48 overflow-y-auto">
                                              {presencasDoAluno.map((p) => (
                                                <div key={p.id} className="flex items-center justify-between text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                                                  <span className="text-slate-600">{formatarDataCalendario(p.data)}</span>
                                                  <span className={`font-bold ${p.presente ? 'text-emerald-700' : 'text-slate-400'}`}>
                                                    {p.presente ? 'PRESENTE' : 'FALTOU'}
                                                  </span>
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                        <div>
                                          <p className="text-xs font-bold text-slate-600 uppercase mb-2">Avaliações de Desempenho</p>
                                          {avaliacoesDoAluno.length === 0 ? (
                                            <p className="text-xs text-slate-400">Nenhuma avaliação registrada ainda.</p>
                                          ) : (
                                            <div className="space-y-1.5 max-h-48 overflow-y-auto">
                                              {avaliacoesDoAluno.map((a) => (
                                                <div key={a.id} className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                                                  <p className="text-[11px] font-bold text-emerald-700">{formatarDataCalendario(a.data)}</p>
                                                  <p className="text-xs text-slate-600 whitespace-pre-wrap">{a.texto}</p>
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-center py-12 bg-white rounded-xl border border-dashed border-slate-300 p-6 max-w-md mx-auto">
                <AlertTriangle className="w-12 h-12 text-amber-400 mx-auto mb-2" />
                <p className="text-slate-500 font-medium">Não encontrei o cadastro da sua igreja. Fale com a coordenação.</p>
              </div>
            )
          ) : (
            <div className="text-center py-12 bg-white rounded-xl border border-dashed border-slate-300 p-6 max-w-md mx-auto">
              <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-2" />
              <p className="text-slate-500 font-medium">Faça login pra ver o portal da sua igreja.</p>
              <button
                onClick={() => setAbaAtiva('loginIgreja')}
                className="mt-4 inline-flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 transition"
              >
                Entrar
              </button>
            </div>
          )
        )}

        {abaAtiva === 'login' && (
          <div className="min-h-[65vh] flex items-center justify-center py-10 px-2">
            <div className="w-full max-w-sm">
              <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
                <div className="relative overflow-hidden bg-gradient-to-br from-emerald-700 via-emerald-600 to-emerald-800 px-6 py-8 text-center">
                  <Guitar className="w-36 h-36 absolute -right-6 -top-6 rotate-12 text-white opacity-10 pointer-events-none" />
                  <Music className="w-20 h-20 absolute -left-6 bottom-0 -rotate-12 text-white opacity-10 pointer-events-none" />
                  <img
                    src="/logo-acordes-de-davi.svg"
                    alt="Logo Acordes de Davi"
                    className="w-16 h-16 mx-auto mb-3 relative z-10 drop-shadow"
                  />
                  <h2 className="text-white font-serif font-bold text-xl tracking-wide relative z-10">Painel Administrativo</h2>
                  <p className="text-emerald-100 text-xs mt-1 relative z-10">Projeto Acordes de Davi</p>
                </div>

                <div className="p-6">
                  <div className="flex items-center gap-2 text-slate-500 text-xs mb-5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Acesso restrito — use seu e-mail e senha do Firebase.</span>
                  </div>

                  {erroLogin && (
                    <div className="mb-4 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{erroLogin}</span>
                    </div>
                  )}
                  {mensagemResetSenha && (
                    <div className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-700 p-3 rounded-lg text-xs flex items-center gap-2">
                      <CheckCircle className="w-4 h-4 shrink-0" />
                      <span>{mensagemResetSenha}</span>
                    </div>
                  )}

                  <form onSubmit={fazerLogin} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">E-mail</label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="email"
                          required
                          value={emailAdmin}
                          onChange={(e) => setEmailAdmin(e.target.value)}
                          placeholder="ex: auladeinstrumentos@..."
                          className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Senha</label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="password"
                          required
                          value={senhaAdmin}
                          onChange={(e) => setSenhaAdmin(e.target.value)}
                          placeholder="••••••••"
                          className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => enviarResetSenha(emailAdmin, setErroLogin)}
                        className="mt-1.5 text-xs text-emerald-700 hover:text-emerald-800 font-medium underline underline-offset-2"
                      >
                        Esqueci minha senha
                      </button>
                    </div>

                    <div className="pt-2 flex flex-col gap-2">
                      <button
                        type="submit"
                        className="w-full bg-gradient-to-r from-emerald-600 to-emerald-700 text-white font-semibold py-2.5 rounded-lg text-sm hover:from-emerald-700 hover:to-emerald-800 transition shadow-md flex items-center justify-center gap-2"
                      >
                        <LogIn className="w-4 h-4" /> Entrar no Painel
                      </button>
                      <button
                        type="button"
                        onClick={() => setAbaAtiva('painel')}
                        className="w-full px-3 py-2 border border-slate-300 text-slate-600 font-medium rounded-lg text-sm hover:bg-slate-50 transition text-center"
                      >
                        Voltar
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Cartão do recibo — fica FORA de qualquer aba (não é mais só dentro de "pagamentos"),
          porque abrirRecibo/abrirReciboIgreja também são chamados do Portal do Aluno e do
          Portal da Igreja: antes, pedir o recibo por ali guardava o item mas não mostrava
          nada, porque esse bloco só existia dentro da aba Pagamentos (admin). Agora aparece
          por cima de qualquer tela, pra qualquer um dos três papéis. */}
      {itemRecibo && (
        <div className="fixed inset-0 z-[999] bg-slate-900/60 flex flex-col items-center p-4 overflow-y-auto print:bg-white print:p-0 print:static">
          {/* Barra de botões — de propósito FORA do cartão (fora da div com ref={reciboRef}),
              porque o html2canvas (usado em "Baixar PDF") tira uma "foto" exata do que está
              dentro dessa div, sem respeitar a classe "print:hidden" (que só funciona pra
              impressão/"Salvar como PDF" do navegador, não pra essa foto). Deixando os botões
              fora da área fotografada/impressa, eles nunca aparecem no recibo gerado, por
              nenhum dos dois caminhos. */}
          <div className="max-w-2xl w-full flex flex-wrap justify-end gap-2 mb-3 mt-2 print:hidden">
            <button
              onClick={baixarPdfRecibo}
              disabled={gerandoPdfRecibo}
              className="bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 shadow transition"
            >
              <Download className="w-4 h-4" /> {gerandoPdfRecibo ? 'Gerando PDF...' : 'Baixar PDF'}
            </button>
            <button
              onClick={() => window.print()}
              className="bg-slate-600 hover:bg-slate-700 text-white px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-2 shadow transition"
            >
              <Printer className="w-4 h-4" /> Imprimir
            </button>
            <button
              onClick={() => setItemRecibo(null)}
              className="bg-slate-200 hover:bg-slate-300 text-slate-700 px-3 py-2 rounded-lg text-xs font-bold transition"
            >
              Fechar
            </button>
          </div>

          <div
            ref={reciboRef}
            className="bg-white border-8 border-double border-emerald-800 p-8 sm:p-12 rounded-2xl shadow-xl max-w-2xl w-full mx-auto text-center relative overflow-hidden print:shadow-none print:border-8 mb-8"
          >
            {/* Marca d'água — logo bem clarinha atrás do conteúdo, some das telas de edição, mas fica na impressão/PDF */}
            <img
              src="/logo-acordes-de-davi.svg"
              alt=""
              aria-hidden="true"
              className="absolute inset-0 m-auto w-2/3 max-w-xs opacity-[0.16] pointer-events-none select-none"
            />

            <div className="relative z-10">
              <div className="mb-6">
                <img src="/logo-acordes-de-davi.svg" alt="Logo Acordes de Davi" className="w-14 h-14 mx-auto mb-2" />
                <h1 className="text-xl sm:text-2xl font-serif font-bold text-emerald-900 uppercase tracking-widest">Projeto Acordes de Davi</h1>
                <p className="text-xs uppercase tracking-widest text-emerald-600 font-semibold mt-1">A Música Transforma Vidas</p>
              </div>

              <h2 className="text-3xl font-serif font-bold text-slate-800 tracking-wide mb-1">Recibo de Pagamento</h2>
              <p className="text-xs font-semibold text-slate-500 tracking-widest mb-6 h-4">
                {itemRecibo.numeroRecibo ? `Nº ${String(itemRecibo.numeroRecibo).padStart(6, '0')}` : ''}
              </p>

              <div className="text-left space-y-1.5 text-sm text-slate-700 mb-6">
                <p>
                  <span className="font-semibold text-slate-800">{itemRecibo.origem === 'igreja' ? 'Igreja mantenedora:' : 'Aluno(a):'}</span>{' '}
                  {itemRecibo.nome}
                </p>
                <p><span className="font-semibold text-slate-800">Polo:</span> {LOCALIZACOES.find(l => l.id === itemRecibo.local)?.nome}</p>
                {itemRecibo.instrumento && (
                  <p><span className="font-semibold text-slate-800">Instrumento:</span> {itemRecibo.instrumento}</p>
                )}
                <p>
                  <span className="font-semibold text-slate-800">Tipo de cobrança:</span>{' '}
                  {itemRecibo.tipoPagamento === 'individual'
                    ? `Individual (${quantidadeAulasRecibo} aula${quantidadeAulasRecibo > 1 ? 's' : ''})`
                    : 'Pacote'}
                </p>
                <p>
                  <span className="font-semibold text-slate-800">Forma de pagamento:</span>{' '}
                  {itemRecibo.formaPagamento === 'pix' ? 'Pix' : itemRecibo.formaPagamento === 'dinheiro' ? 'Dinheiro' : 'Outro'}
                </p>
                <p>
                  <span className="font-semibold text-slate-800">Data do pagamento:</span>{' '}
                  {itemRecibo.dataPagamento ? new Date(itemRecibo.dataPagamento + 'T00:00:00').toLocaleDateString('pt-BR') : '-'}
                </p>
              </div>

              {/* Só o admin edita quantidade/valor antes de gerar — aluno e igreja veem
                  direto o valor já combinado/lançado, sem poder alterar nada aqui. */}
              {souAdmin ? (
                <>
                  {itemRecibo.tipoPagamento === 'individual' && (
                    <div className="mb-4 print:hidden flex items-center justify-center gap-2">
                      <label className="text-xs font-semibold text-slate-600 uppercase">Quantidade de aulas</label>
                      <input
                        type="number"
                        min="1"
                        value={quantidadeAulasRecibo}
                        onChange={(e) => {
                          const qtd = Math.max(1, Number(e.target.value) || 1);
                          setQuantidadeAulasRecibo(qtd);
                          setValorRecibo(String(valorSugeridoRecibo(itemRecibo, LOCALIZACOES.find(l => l.id === itemRecibo.local), qtd)));
                        }}
                        className="w-20 px-2 py-1.5 border border-slate-300 rounded-lg text-sm text-center"
                      />
                    </div>
                  )}

                  <div className="mb-6 print:hidden flex items-center justify-center gap-2">
                    <label className="text-xs font-semibold text-slate-600 uppercase">Valor (editável)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={valorRecibo}
                      onChange={(e) => setValorRecibo(e.target.value)}
                      className="w-32 px-2 py-1.5 border border-slate-300 rounded-lg text-sm text-center"
                    />
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-400 mb-2 print:hidden">Valor lançado pela coordenação:</p>
              )}

              <p className="text-4xl font-bold text-emerald-900 border-t-2 border-b-2 border-emerald-600 py-4 mb-6">
                {formatarBRL(valorRecibo)}
              </p>

              <p className="text-sm text-slate-700 max-w-xl mx-auto leading-relaxed mb-8">
                O Projeto Acordes de Davi - Gabriel Basilio de Miranda, CPF 12554043701, dizemos que: "Recebemos de{' '}
                <strong className="text-emerald-900">{itemRecibo.nome}</strong> o valor acima referente ao pagamento{' '}
                {itemRecibo.instrumento ? `das aulas de ${itemRecibo.instrumento}` : 'do pacote de aulas'} no Projeto Acordes de Davi, polo{' '}
                {LOCALIZACOES.find(l => l.id === itemRecibo.local)?.nome}."
              </p>

              {itemRecibo.origem === 'igreja' && (
                <div className="text-left max-w-xl mx-auto mb-8">
                  <p className="text-xs font-semibold text-slate-800 uppercase tracking-wide mb-2 border-b border-slate-200 pb-1">
                    Alunos atendidos por esse pacote
                  </p>
                  <ul className="text-sm text-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-0.5 list-disc list-inside">
                    {agendamentos.filter(a => a.local === itemRecibo.local).map((a) => (
                      <li key={a.id}>
                        {a.nome} <span className="text-xs text-slate-500 capitalize">— {a.instrumento}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {dadosProprietario.nome && (
                <div className="text-left max-w-xl mx-auto mb-2 text-[11px] text-slate-600 leading-relaxed">
                  <p className="font-semibold text-slate-700 uppercase tracking-wide text-[10px] mb-0.5">Emitido por</p>
                  <p>{dadosProprietario.nome}{dadosProprietario.cpf ? ` — CPF/CNPJ: ${dadosProprietario.cpf}` : ''}</p>
                  {dadosProprietario.endereco && <p>{dadosProprietario.endereco}</p>}
                </div>
              )}

              <div className="mt-10 pt-6 border-t border-slate-300 text-xs text-slate-600">
                <div className="border-b border-slate-400 w-56 mb-1 mx-auto"></div>
                <p className="font-bold text-slate-800">Coordenação do Projeto</p>
                <p className="text-slate-500">Recibo emitido em: {new Date().toLocaleDateString('pt-BR')}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      <footer className="bg-white border-t border-slate-200 mt-8 py-4 text-center text-xs text-slate-500 print:hidden">
        Projeto Acordes de Davi &bull; Sistema Integrado com Firebase
      </footer>
    </div>
    </>
  );
}
