import React, { useState, useEffect, useRef } from 'react';
import { Music } from 'lucide-react';
import { signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { collection, query, where, onSnapshot, doc } from 'firebase/firestore';
import { auth, db } from './firebase.js';

import { formatarHorario } from './utilitarios.mjs';
import AbaAvaliacoes from './componentes/AbaAvaliacoes.jsx';
import AbaBanda from './componentes/AbaBanda.jsx';
import AbaCertificados from './componentes/AbaCertificados.jsx';
import AbaConfiguracoes from './componentes/AbaConfiguracoes.jsx';
import AbaFinanceiro from './componentes/AbaFinanceiro.jsx';
import AbaGerenciar from './componentes/AbaGerenciar.jsx';
import AbaHorarios from './componentes/AbaHorarios.jsx';
import AbaIgrejas from './componentes/AbaIgrejas.jsx';
import AbaLogin from './componentes/AbaLogin.jsx';
import AbaLoginAluno from './componentes/AbaLoginAluno.jsx';
import AbaLoginIgreja from './componentes/AbaLoginIgreja.jsx';
import AbaMateriais from './componentes/AbaMateriais.jsx';
import AbaNovoAgendamento from './componentes/AbaNovoAgendamento.jsx';
import AbaPagamentos from './componentes/AbaPagamentos.jsx';
import AbaPainel from './componentes/AbaPainel.jsx';
import AbaPauta from './componentes/AbaPauta.jsx';
import AbaPortalAluno from './componentes/AbaPortalAluno.jsx';
import AbaPortalIgreja from './componentes/AbaPortalIgreja.jsx';
import AbaRelatorios from './componentes/AbaRelatorios.jsx';
import AbaVagas from './componentes/AbaVagas.jsx';
import AvisoOffline from './componentes/AvisoOffline.jsx';
import VinhetaAbertura from './componentes/VinhetaAbertura.jsx';
import CardPagamento from './componentes/CardPagamento.jsx';
import Cabecalho from './componentes/Cabecalho.jsx';
import ModalEdicaoAluno from './componentes/ModalEdicaoAluno.jsx';
import ModalAdicionarHorario from './componentes/ModalAdicionarHorario.jsx';
import ModalAvaliacoesAluno from './componentes/ModalAvaliacoesAluno.jsx';
import ModalRecibo from './componentes/ModalRecibo.jsx';
import useAcessoPortal from './hooks/useAcessoPortal.jsx';
import useAlunos from './hooks/useAlunos.js';
import useAutenticacao from './hooks/useAutenticacao.js';
import useConfiguracao from './hooks/useConfiguracao.js';
import useContatos from './hooks/useContatos.js';
import useFinanceiro from './hooks/useFinanceiro.js';
import useHorariosPolos from './hooks/useHorariosPolos.js';
import useIgrejas from './hooks/useIgrejas.js';
import usePortal from './hooks/usePortal.js';
import usePresencasAvaliacoes from './hooks/usePresencasAvaliacoes.js';
import useRelatorios from './hooks/useRelatorios.js';
import useVagas from './hooks/useVagas.js';
import { POLOS_PADRAO, INSTRUMENTOS_PADRAO } from './constantes.mjs';
import { ADMIN_EMAIL, paraISO, gerarDatasDaTurma, calcularVencimentoPeriodico, numParcelasDoPolo, cicloVencimentoDiasDoPolo } from './regras.mjs';

export default function App() {
  const [agendamentos, setAgendamentos] = useState([]);
  const [vagasOcupadas, setVagasOcupadas] = useState([]);
  const [turmasCadastradas, setTurmasCadastradas] = useState([]);
  const [polosCadastrados, setPolosCadastrados] = useState([]);
  const [instrumentosCadastrados, setInstrumentosCadastrados] = useState([]);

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
  const [avaliacoesCadastradas, setAvaliacoesCadastradas] = useState([]);
  const [materiaisCadastrados, setMateriaisCadastrados] = useState([]);

  // --- Despesas e metas de faturamento (aba Financeiro) — dados sensíveis, só o admin lê/edita ---
  const [despesasCadastradas, setDespesasCadastradas] = useState([]);
  const [metasCadastradas, setMetasCadastradas] = useState([]);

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
  // O FORMULÁRIO (o que aparece nos campos da aba Configurações) nunca era preenchido
  // com o que já estava salvo — sempre abria em branco, mesmo com os dados já
  // cadastrados antes. Isso enganava (parecia que "os dados tinham desaparecido"),
  // e tinha um risco sério: clicar em "Salvar Dados" com os campos em branco
  // sobrescrevia o cadastro real com nada. Esse efeito copia pro formulário o que
  // realmente está salvo, sempre que esse dado chegar/mudar.
  useEffect(() => {
    setFormProprietario({ nome: dadosProprietario.nome, cpf: dadosProprietario.cpf, endereco: dadosProprietario.endereco });
  }, [dadosProprietario.nome, dadosProprietario.cpf, dadosProprietario.endereco]);

  const [loading, setLoading] = useState(true);
  const [abaAtiva, setAbaAtiva] = useState('painel');
  const [usuario, setUsuario] = useState(null);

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

  const descreverAula = (item) =>
    `${LOCALIZACOES.find(l => l.id === item.local)?.nome || item.local || 'Sem polo'} · ${item.instrumento || '—'} · ${formatarHorario({ ...item, dia: diaDoAgendamento(item) })}`;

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

    // Materiais/vídeos de estudo — pública pra leitura (qualquer aluno logado vê a lista).
    const unsubMateriais = onSnapshot(collection(db, 'materiais'), (snapshot) => {
      setMateriaisCadastrados(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (error) => {
      console.error("Erro ao buscar materiais:", error);
    });

    return () => {
      unsubAuth();
      unsubVagas();
      unsubTurmas();
      unsubPolos();
      unsubInstrumentos();
      unsubMateriais();
    };
  }, []);

  // Igrejas e dados do proprietário NÃO são públicos: a regra do Firestore só libera
  // igrejas pro admin (todas) ou pra própria igreja (uid dela), e os dados do
  // proprietário (nome, CPF, endereço do recibo) só pra quem está logado de verdade
  // (não vale o login anônimo que o app cria pra visitante). Por isso essas duas
  // buscas rodam depois que o login resolve, e de novo quando o login muda — igual
  // agendamentos/presenças/avaliações, logo abaixo.
  useEffect(() => {
    if (!usuario) {
      setIgrejasCadastradas([]);
      setDadosProprietario({ nome: '', cpf: '', endereco: '' });
      setProprietarioCarregado(false);
      return;
    }
    const filtroIgrejas = souAdmin
      ? collection(db, 'igrejas')
      : query(collection(db, 'igrejas'), where('uid', '==', usuario.uid));
    const unsubIgrejas = onSnapshot(filtroIgrejas, (snapshot) => {
      setIgrejasCadastradas(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (error) => {
      console.error("Erro ao buscar igrejas:", error);
    });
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
    return () => { unsubIgrejas(); unsubProprietario(); };
  }, [usuario?.uid, souAdmin]);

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
        }, (error) => {
          console.error("Erro ao buscar cobranças:", error);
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

  // --- Hooks por domínio (etapa 3 da divisão do App.jsx) ---
  const { emailAdmin, setEmailAdmin, senhaAdmin, setSenhaAdmin, erroLogin, setErroLogin, emailAluno, setEmailAluno, senhaAluno, setSenhaAluno, erroLoginAluno, setErroLoginAluno, emailIgreja, setEmailIgreja, senhaIgreja, setSenhaIgreja, erroLoginIgreja, setErroLoginIgreja, mensagemResetSenha, setMensagemResetSenha, fazerLogin, fazerLogout, fazerLoginAluno, fazerLoginIgreja, enviarResetSenha } = useAutenticacao({ setAbaAtiva });
  const { novoMaterial, setNovoMaterial, erroMaterial, setErroMaterial, salvandoMaterial, setSalvandoMaterial, formProprietario, setFormProprietario, salvandoProprietario, setSalvandoProprietario, mensagemProprietario, setMensagemProprietario, alunoCertificado, setAlunoCertificado, instrumentoCertificado, setInstrumentoCertificado, emitirCertificado, setEmitirCertificado, adicionarMaterial, removerMaterial, salvarProprietario, fazerBackup } = useConfiguracao({ agendamentos, turmasCadastradas, polosCadastrados, vagasOcupadas, dadosProprietario });
  const { formNovoIntegranteBanda, setFormNovoIntegranteBanda, novaTurma, setNovaTurma, erroTurma, setErroTurma, avisoTurma, setAvisoTurma, salvandoTurma, setSalvandoTurma, novoPolo, setNovoPolo, erroPolo, setErroPolo, salvandoPolo, setSalvandoPolo, editandoPolo, setEditandoPolo, novoInstrumento, setNovoInstrumento, erroInstrumento, setErroInstrumento, salvandoInstrumento, setSalvandoInstrumento, editandoInstrumento, setEditandoInstrumento, instrumentosAberto, setInstrumentosAberto, adicionarTurma, removerTurma, removerHorarioDaTurma, restaurarGradePadrao, adicionarPolo, iniciarEdicaoPolo, cancelarEdicaoPolo, salvarEdicaoPolo, removerPolo, restaurarPolosPadrao, adicionarInstrumento, iniciarEdicaoInstrumento, cancelarEdicaoInstrumento, salvarEdicaoInstrumento, removerInstrumento, restaurarInstrumentosPadrao, adicionarIntegranteBanda, alterarIntegranteBanda, removerIntegranteBanda } = useHorariosPolos({ turmasCadastradas, vagasOcupadas, idsPadrao, polosCadastrados, idsInstrumentosPadrao, instrumentosCadastrados, INSTRUMENTOS, LOCALIZACOES });
  const { poloSelecionado, setPoloSelecionado, instrumentoSelecionado, setInstrumentoSelecionado, vagaSelecionada, setVagaSelecionada, instrumentosDoPolo, vagasDisponiveis, vagasPorDia, poloEstaLotado, relatorioVagas, diagnosticoVagas, corrigirVagas } = useVagas({ INSTRUMENTOS, turmasCadastradas, vagasOcupadas, souAdmin, agendamentos, LOCALIZACOES, diaDoAgendamento });
  const { datasSelecionadasPauta, setDatasSelecionadasPauta, filtroLocalPauta, setFiltroLocalPauta, filtroInstrumentoPauta, setFiltroInstrumentoPauta, novaAvaliacao, setNovaAvaliacao, salvandoAvaliacao, setSalvandoAvaliacao, avaliacaoEmEdicao, setAvaliacaoEmEdicao, faltaEmEdicao, setFaltaEmEdicao, avaliandoAluno, setAvaliandoAluno, poloAvaliacoesFiltro, setPoloAvaliacoesFiltro, anotacoesIA, setAnotacoesIA, gerandoComIA, setGerandoComIA, erroIA, setErroIA, abrirAvaliacoesDoAluno, fecharAvaliacoesDoAluno, gerarAvaliacaoComIA, alternarPresenca, alternarPresencaData, presencaNaData, marcarPresencaData, marcarFaltaData, removerPresencaData, adicionarAvaliacao, removerAvaliacao, salvarEdicaoAvaliacao, agoraTick, setAgoraTick, itensFaltaAutomaticaHoje } = usePresencasAvaliacoes({ avaliacoesCadastradas, usuario, presencasCadastradas, souAdmin, agendamentos, LOCALIZACOES, diaDoAgendamento });
  const { editandoAluno, setEditandoAluno, erroEdicaoAluno, setErroEdicaoAluno, salvandoEdicaoAluno, setSalvandoEdicaoAluno, adicionandoHorarioPara, setAdicionandoHorarioPara, novoHorarioForm, setNovoHorarioForm, erroAdicaoHorario, setErroAdicaoHorario, salvandoAdicaoHorario, setSalvandoAdicaoHorario, filtroLocal, setFiltroLocal, filtroInstrumento, setFiltroInstrumento, dadosAluno, setDadosAluno, erroAgendamento, setErroAgendamento, salvandoAgendamento, setSalvandoAgendamento, handleAgendar, excluirAgendamento, iniciarEdicaoAluno, cancelarEdicaoAluno, salvarEdicaoAluno, iniciarAdicaoHorario, cancelarAdicaoHorario, salvarAdicaoHorario, handleImportarBackup, handleMigrarSaoLuiz, agendamentosFiltrados } = useAlunos({ poloSelecionado, instrumentoSelecionado, vagaSelecionada, vagasOcupadas, vagasDisponiveis, setUsuario, setMensagemSucesso, setPoloSelecionado, setInstrumentoSelecionado, setVagaSelecionada, setAbaAtiva, agendamentos, setMensagemImportacao, setNovaAvaliacao, turmasCadastradas, usuario, polosCadastrados });
  const { pixCobranca, setPixCobranca, gerandoPixCobranca, setGerandoPixCobranca, novaDespesa, setNovaDespesa, salvandoDespesa, setSalvandoDespesa, novaMeta, setNovaMeta, salvandoMeta, setSalvandoMeta, gerandoPdfRelatorio, setGerandoPdfRelatorio, filtroLocalPagamentos, setFiltroLocalPagamentos, itemRecibo, setItemRecibo, quantidadeAulasRecibo, setQuantidadeAulasRecibo, valorRecibo, setValorRecibo, gerandoPdfRecibo, setGerandoPdfRecibo, reciboRef, pixEmAndamento, setPixEmAndamento, dadosPix, setDadosPix, erroPix, setErroPix, gerandoPix, setGerandoPix, adicionarDespesa, removerDespesa, adicionarOuAtualizarMeta, removerMeta, dispararReciboAutomatico, garantirNumeroRecibo, alternarPagamento, alterarTipoPagamento, alterarFormaPagamento, alterarDataPagamento, definirTipoPagamentoPorPolo, abrirRecibo, abrirReciboIgreja, baixarPdfRecibo, baixarPdfElemento, alterarValorCombinado, alterarValorAulaCombinado, pagarComPix, valorAutoPreenchidoRef, cobrancasPorChamada, alternarCobrancaPaga, gerarPixCobranca } = useFinanceiro({ usuario, agendamentos, LOCALIZACOES, proprietarioCarregadoRef, souAdmin, proprietarioCarregado, presencasCadastradas, cobrancasPagas });
  const { novaIgreja, setNovaIgreja, erroIgreja, setErroIgreja, salvandoIgreja, setSalvandoIgreja, editandoIgreja, setEditandoIgreja, acessoIgrejaAberto, setAcessoIgrejaAberto, formAcessoIgreja, setFormAcessoIgreja, erroAcessoIgreja, setErroAcessoIgreja, salvandoAcessoIgreja, setSalvandoAcessoIgreja, igrejaComPixAberto, setIgrejaComPixAberto, igrejaAlunoExpandido, setIgrejaAlunoExpandido, dadosPixIgreja, setDadosPixIgreja, erroPixIgreja, setErroPixIgreja, gerandoPixIgreja, setGerandoPixIgreja, adicionarIgreja, iniciarEdicaoIgreja, cancelarEdicaoIgreja, salvarEdicaoIgreja, removerIgreja, criarRegistroPacotePolo, alterarValorCombinadoIgreja, alterarFormaPagamentoIgreja, alterarDataPagamentoIgreja, alternarPagamentoIgreja, alterarValorParcelaIgreja, alterarDataPagamentoParcelaIgreja, alternarPagamentoParcelaIgreja, criarOuRedefinirAcessoIgreja, gerarPixIgreja } = useIgrejas({ igrejasCadastradas, garantirNumeroRecibo, dispararReciboAutomatico, usuario, setMensagemSucesso });
  const { abaRelatorio, setAbaRelatorio, relatorioMesFiltro, setRelatorioMesFiltro, relatorioPoloFiltro, setRelatorioPoloFiltro, relatorioInstrumentoFiltro, setRelatorioInstrumentoFiltro, relatorioConteudoRef, relatorioFinanceiro, relatorioPagamentosFlat, relatorioGeralAlunos, relatorioChamadaAgregado, relatorioFinanceiroMensal } = useRelatorios({ agendamentos, LOCALIZACOES, diaDoAgendamento, igrejasCadastradas, turmasCadastradas, presencasCadastradas, despesasCadastradas, metasCadastradas });
  const { painelAcessoAberto, setPainelAcessoAberto, contasLogin, setContasLogin, escolhaAcesso, setEscolhaAcesso, corrigindoAcesso, setCorrigindoAcesso, mensagemAcesso, setMensagemAcesso, buscaAcessoManual, setBuscaAcessoManual, selecaoAcessoManual, setSelecaoAcessoManual, mostrarSemLogin, setMostrarSemLogin, mostrarCompartilhadosAprovados, setMostrarCompartilhadosAprovados, uidsConsultadosRef, gruposDuplicados, aprovarGrupoDuplicado, gruposAcessoPortal, alunosAcessoManual, chamarApiAcesso, contaSugerida, unificarAcesso, corrigirCasosClaros, aprovarCompartilhamento, tirarDoEmailCompartilhado, renderCompartilhado, renderEscolhaConta } = useAcessoPortal({ agendamentos, souAdmin, usuario, descreverAula });
  const { contatosUnicosPorPolo, exportarContatosPolo, exportarContatosTodosPolos, gerarPdfListaContatos, exportarContatosPdfPolo, exportarContatosPdfTodosPolos } = useContatos({ agendamentos, LOCALIZACOES });
  const { meusAgendamentos, nomesNoMeuLogin, loginCompartilhado, saudacaoPortal, meusInstrumentos, meusAlunosIgreja } = usePortal({ usuario, agendamentos, minhaIgreja, pixEmAndamento, setPixEmAndamento, setDadosPix, igrejaComPixAberto, igrejasCadastradas, setIgrejaComPixAberto, setDadosPixIgreja });

  // --- Exportar contatos dos alunos por polo, pra importar no telefone e adicionar em
  // massa nos grupos/listas de transmissão do WhatsApp -----------------------------------
  // O WhatsApp não tem um jeito de "colar uma lista de números" direto — ele sempre lê os
  // contatos já salvos no telefone. Por isso a exportação aqui não é uma lista simples: é
  // um arquivo .vcf (cartão de contato/vCard), o formato padrão que o app de Contatos do
  // celular (Android ou iPhone) sabe importar de uma vez só. Depois de importado, os
  // alunos aparecem como contatos normais e já dá pra selecionar todo mundo de um polo de
  // uma vez pra criar um grupo ou lista de transmissão no WhatsApp.

  // --- Relatórios (aba Relatórios): reaproveita o que já existe (relatorioFinanceiro,
  // presenças, agendamentos) em formatos prontos pra tabela + exportação. ---

  const renderCardPagamento = (item) => (
    <CardPagamento key={item.id} item={item} LOCALIZACOES={LOCALIZACOES} alterarTipoPagamento={alterarTipoPagamento} alterarFormaPagamento={alterarFormaPagamento} alterarDataPagamento={alterarDataPagamento} diaDoAgendamento={diaDoAgendamento} alterarValorAulaCombinado={alterarValorAulaCombinado} alterarValorCombinado={alterarValorCombinado} alternarPagamento={alternarPagamento} abrirRecibo={abrirRecibo} />
  );

  return (
    <>
      <AvisoOffline />
      <VinhetaAbertura />
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans">
      <Cabecalho setAbaAtiva={setAbaAtiva} abaAtiva={abaAtiva} souAdmin={souAdmin} souAluno={souAluno} souIgreja={souIgreja} usuario={usuario} fazerLogout={fazerLogout} />

      <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 print:p-0 print:max-w-none">
        {abaAtiva === 'painel' && (
          <AbaPainel souAdmin={souAdmin} LOCALIZACOES={LOCALIZACOES} agendamentos={agendamentos} diaDoAgendamento={diaDoAgendamento} loading={loading} poloEstaLotado={poloEstaLotado} setAbaAtiva={setAbaAtiva} setInstrumentoSelecionado={setInstrumentoSelecionado} setPoloSelecionado={setPoloSelecionado} setVagaSelecionada={setVagaSelecionada} />
        )}

        {abaAtiva === 'gerenciar' && (
          <AbaGerenciar INSTRUMENTOS={INSTRUMENTOS} LOCALIZACOES={LOCALIZACOES} agendamentos={agendamentos} agendamentosFiltrados={agendamentosFiltrados} alunosAcessoManual={alunosAcessoManual} aprovarGrupoDuplicado={aprovarGrupoDuplicado} buscaAcessoManual={buscaAcessoManual} contasLogin={contasLogin} contatosUnicosPorPolo={contatosUnicosPorPolo} corrigindoAcesso={corrigindoAcesso} corrigirCasosClaros={corrigirCasosClaros} descreverAula={descreverAula} diaDoAgendamento={diaDoAgendamento} excluirAgendamento={excluirAgendamento} exportarContatosPdfPolo={exportarContatosPdfPolo} exportarContatosPdfTodosPolos={exportarContatosPdfTodosPolos} exportarContatosPolo={exportarContatosPolo} exportarContatosTodosPolos={exportarContatosTodosPolos} filtroInstrumento={filtroInstrumento} filtroLocal={filtroLocal} gruposAcessoPortal={gruposAcessoPortal} gruposDuplicados={gruposDuplicados} iniciarAdicaoHorario={iniciarAdicaoHorario} iniciarEdicaoAluno={iniciarEdicaoAluno} mensagemAcesso={mensagemAcesso} mostrarCompartilhadosAprovados={mostrarCompartilhadosAprovados} mostrarSemLogin={mostrarSemLogin} painelAcessoAberto={painelAcessoAberto} renderCompartilhado={renderCompartilhado} renderEscolhaConta={renderEscolhaConta} selecaoAcessoManual={selecaoAcessoManual} setAbaAtiva={setAbaAtiva} setBuscaAcessoManual={setBuscaAcessoManual} setFiltroInstrumento={setFiltroInstrumento} setFiltroLocal={setFiltroLocal} setMensagemAcesso={setMensagemAcesso} setMostrarCompartilhadosAprovados={setMostrarCompartilhadosAprovados} setMostrarSemLogin={setMostrarSemLogin} setPainelAcessoAberto={setPainelAcessoAberto} setSelecaoAcessoManual={setSelecaoAcessoManual} souAdmin={souAdmin} />
        )}

        <ModalEdicaoAluno editandoAluno={editandoAluno} salvarEdicaoAluno={salvarEdicaoAluno} cancelarEdicaoAluno={cancelarEdicaoAluno} setEditandoAluno={setEditandoAluno} LOCALIZACOES={LOCALIZACOES} INSTRUMENTOS={INSTRUMENTOS} turmasCadastradas={turmasCadastradas} vagasOcupadas={vagasOcupadas} novaAvaliacao={novaAvaliacao} setNovaAvaliacao={setNovaAvaliacao} salvandoAvaliacao={salvandoAvaliacao} adicionarAvaliacao={adicionarAvaliacao} avaliacoesCadastradas={avaliacoesCadastradas} avaliacaoEmEdicao={avaliacaoEmEdicao} setAvaliacaoEmEdicao={setAvaliacaoEmEdicao} salvarEdicaoAvaliacao={salvarEdicaoAvaliacao} removerAvaliacao={removerAvaliacao} erroEdicaoAluno={erroEdicaoAluno} salvandoEdicaoAluno={salvandoEdicaoAluno} />

        <ModalAdicionarHorario adicionandoHorarioPara={adicionandoHorarioPara} salvarAdicaoHorario={salvarAdicaoHorario} cancelarAdicaoHorario={cancelarAdicaoHorario} novoHorarioForm={novoHorarioForm} setNovoHorarioForm={setNovoHorarioForm} LOCALIZACOES={LOCALIZACOES} INSTRUMENTOS={INSTRUMENTOS} turmasCadastradas={turmasCadastradas} vagasOcupadas={vagasOcupadas} erroAdicaoHorario={erroAdicaoHorario} salvandoAdicaoHorario={salvandoAdicaoHorario} />
        <ModalAvaliacoesAluno avaliandoAluno={avaliandoAluno} fecharAvaliacoesDoAluno={fecharAvaliacoesDoAluno} anotacoesIA={anotacoesIA} setAnotacoesIA={setAnotacoesIA} gerandoComIA={gerandoComIA} gerarAvaliacaoComIA={gerarAvaliacaoComIA} erroIA={erroIA} novaAvaliacao={novaAvaliacao} setNovaAvaliacao={setNovaAvaliacao} salvandoAvaliacao={salvandoAvaliacao} adicionarAvaliacao={adicionarAvaliacao} avaliacoesCadastradas={avaliacoesCadastradas} avaliacaoEmEdicao={avaliacaoEmEdicao} setAvaliacaoEmEdicao={setAvaliacaoEmEdicao} salvarEdicaoAvaliacao={salvarEdicaoAvaliacao} removerAvaliacao={removerAvaliacao} />

        {abaAtiva === 'pauta' && (
          <AbaPauta INSTRUMENTOS={INSTRUMENTOS} LOCALIZACOES={LOCALIZACOES} agendamentos={agendamentos} datasSelecionadasPauta={datasSelecionadasPauta} diaDoAgendamento={diaDoAgendamento} faltaEmEdicao={faltaEmEdicao} filtroInstrumentoPauta={filtroInstrumentoPauta} filtroLocalPauta={filtroLocalPauta} marcarFaltaData={marcarFaltaData} marcarPresencaData={marcarPresencaData} presencaNaData={presencaNaData} removerPresencaData={removerPresencaData} setDatasSelecionadasPauta={setDatasSelecionadasPauta} setFaltaEmEdicao={setFaltaEmEdicao} setFiltroInstrumentoPauta={setFiltroInstrumentoPauta} setFiltroLocalPauta={setFiltroLocalPauta} />
        )}

        {abaAtiva === 'avaliacoes' && (
          <AbaAvaliacoes LOCALIZACOES={LOCALIZACOES} abrirAvaliacoesDoAluno={abrirAvaliacoesDoAluno} agendamentos={agendamentos} avaliacoesCadastradas={avaliacoesCadastradas} diaDoAgendamento={diaDoAgendamento} poloAvaliacoesFiltro={poloAvaliacoesFiltro} setPoloAvaliacoesFiltro={setPoloAvaliacoesFiltro} />
        )}

        {abaAtiva === 'pagamentos' && (
          <AbaPagamentos LOCALIZACOES={LOCALIZACOES} abrirReciboIgreja={abrirReciboIgreja} agendamentos={agendamentos} alterarDataPagamentoIgreja={alterarDataPagamentoIgreja} alterarDataPagamentoParcelaIgreja={alterarDataPagamentoParcelaIgreja} alterarFormaPagamentoIgreja={alterarFormaPagamentoIgreja} alterarTipoPagamento={alterarTipoPagamento} alterarValorCombinadoIgreja={alterarValorCombinadoIgreja} alterarValorParcelaIgreja={alterarValorParcelaIgreja} alternarPagamentoIgreja={alternarPagamentoIgreja} alternarPagamentoParcelaIgreja={alternarPagamentoParcelaIgreja} criarRegistroPacotePolo={criarRegistroPacotePolo} definirTipoPagamentoPorPolo={definirTipoPagamentoPorPolo} filtroLocalPagamentos={filtroLocalPagamentos} igrejasCadastradas={igrejasCadastradas} proximoVencimentoIgreja={proximoVencimentoIgreja} renderCardPagamento={renderCardPagamento} setFiltroLocalPagamentos={setFiltroLocalPagamentos} />
        )}

        {abaAtiva === 'certificados' && (
          <AbaCertificados agendamentos={agendamentos} alunoCertificado={alunoCertificado} emitirCertificado={emitirCertificado} instrumentoCertificado={instrumentoCertificado} setAlunoCertificado={setAlunoCertificado} setEmitirCertificado={setEmitirCertificado} setInstrumentoCertificado={setInstrumentoCertificado} />
        )}

        {abaAtiva === 'horarios' && (
          <AbaHorarios INSTRUMENTOS={INSTRUMENTOS} LOCALIZACOES={LOCALIZACOES} adicionarPolo={adicionarPolo} adicionarTurma={adicionarTurma} avisoTurma={avisoTurma} cancelarEdicaoPolo={cancelarEdicaoPolo} editandoPolo={editandoPolo} erroPolo={erroPolo} erroTurma={erroTurma} iniciarEdicaoPolo={iniciarEdicaoPolo} novaTurma={novaTurma} novoPolo={novoPolo} removerHorarioDaTurma={removerHorarioDaTurma} removerPolo={removerPolo} removerTurma={removerTurma} restaurarGradePadrao={restaurarGradePadrao} restaurarPolosPadrao={restaurarPolosPadrao} salvandoPolo={salvandoPolo} salvandoTurma={salvandoTurma} salvarEdicaoPolo={salvarEdicaoPolo} setEditandoPolo={setEditandoPolo} setNovaTurma={setNovaTurma} setNovoPolo={setNovoPolo} turmasCadastradas={turmasCadastradas} vagasOcupadas={vagasOcupadas} />
        )}

        {abaAtiva === 'vagas' && (
          <AbaVagas INSTRUMENTOS={INSTRUMENTOS} LOCALIZACOES={LOCALIZACOES} corrigirVagas={corrigirVagas} diagnosticoVagas={diagnosticoVagas} relatorioVagas={relatorioVagas} souAdmin={souAdmin} />
        )}

        {abaAtiva === 'banda' && (
          <AbaBanda LOCALIZACOES={LOCALIZACOES} adicionarIntegranteBanda={adicionarIntegranteBanda} alterarIntegranteBanda={alterarIntegranteBanda} formNovoIntegranteBanda={formNovoIntegranteBanda} removerIntegranteBanda={removerIntegranteBanda} setFormNovoIntegranteBanda={setFormNovoIntegranteBanda} />
        )}

        {abaAtiva === 'financeiro' && (
          <AbaFinanceiro LOCALIZACOES={LOCALIZACOES} abrirRecibo={abrirRecibo} abrirReciboIgreja={abrirReciboIgreja} adicionarDespesa={adicionarDespesa} adicionarOuAtualizarMeta={adicionarOuAtualizarMeta} alternarCobrancaPaga={alternarCobrancaPaga} cobrancasPorChamada={cobrancasPorChamada} despesasCadastradas={despesasCadastradas} gerandoPixCobranca={gerandoPixCobranca} gerarPixCobranca={gerarPixCobranca} metasCadastradas={metasCadastradas} novaDespesa={novaDespesa} novaMeta={novaMeta} pixCobranca={pixCobranca} relatorioFinanceiro={relatorioFinanceiro} removerDespesa={removerDespesa} removerMeta={removerMeta} salvandoDespesa={salvandoDespesa} salvandoMeta={salvandoMeta} setNovaDespesa={setNovaDespesa} setNovaMeta={setNovaMeta} setPixCobranca={setPixCobranca} />
        )}

        {abaAtiva === 'igrejas' && (
          <AbaIgrejas LOCALIZACOES={LOCALIZACOES} abrirReciboIgreja={abrirReciboIgreja} acessoIgrejaAberto={acessoIgrejaAberto} adicionarIgreja={adicionarIgreja} agendamentos={agendamentos} alterarDataPagamentoIgreja={alterarDataPagamentoIgreja} alterarDataPagamentoParcelaIgreja={alterarDataPagamentoParcelaIgreja} alterarFormaPagamentoIgreja={alterarFormaPagamentoIgreja} alterarValorCombinadoIgreja={alterarValorCombinadoIgreja} alterarValorParcelaIgreja={alterarValorParcelaIgreja} alternarPagamentoIgreja={alternarPagamentoIgreja} alternarPagamentoParcelaIgreja={alternarPagamentoParcelaIgreja} cancelarEdicaoIgreja={cancelarEdicaoIgreja} criarOuRedefinirAcessoIgreja={criarOuRedefinirAcessoIgreja} dadosPixIgreja={dadosPixIgreja} editandoIgreja={editandoIgreja} erroAcessoIgreja={erroAcessoIgreja} erroIgreja={erroIgreja} erroPixIgreja={erroPixIgreja} formAcessoIgreja={formAcessoIgreja} gerandoPixIgreja={gerandoPixIgreja} gerarPixIgreja={gerarPixIgreja} igrejaComPixAberto={igrejaComPixAberto} igrejasCadastradas={igrejasCadastradas} iniciarEdicaoIgreja={iniciarEdicaoIgreja} novaIgreja={novaIgreja} removerIgreja={removerIgreja} salvandoAcessoIgreja={salvandoAcessoIgreja} salvandoIgreja={salvandoIgreja} salvarEdicaoIgreja={salvarEdicaoIgreja} setAcessoIgrejaAberto={setAcessoIgrejaAberto} setDadosPixIgreja={setDadosPixIgreja} setEditandoIgreja={setEditandoIgreja} setErroAcessoIgreja={setErroAcessoIgreja} setFormAcessoIgreja={setFormAcessoIgreja} setIgrejaComPixAberto={setIgrejaComPixAberto} setMensagemSucesso={setMensagemSucesso} setNovaIgreja={setNovaIgreja} />
        )}

        {abaAtiva === 'relatorios' && (
          <AbaRelatorios INSTRUMENTOS={INSTRUMENTOS} LOCALIZACOES={LOCALIZACOES} abaRelatorio={abaRelatorio} baixarPdfElemento={baixarPdfElemento} gerandoPdfRelatorio={gerandoPdfRelatorio} relatorioChamadaAgregado={relatorioChamadaAgregado} relatorioConteudoRef={relatorioConteudoRef} relatorioFinanceiroMensal={relatorioFinanceiroMensal} relatorioGeralAlunos={relatorioGeralAlunos} relatorioInstrumentoFiltro={relatorioInstrumentoFiltro} relatorioMesFiltro={relatorioMesFiltro} relatorioPagamentosFlat={relatorioPagamentosFlat} relatorioPoloFiltro={relatorioPoloFiltro} setAbaRelatorio={setAbaRelatorio} setRelatorioInstrumentoFiltro={setRelatorioInstrumentoFiltro} setRelatorioMesFiltro={setRelatorioMesFiltro} setRelatorioPoloFiltro={setRelatorioPoloFiltro} />
        )}

        {abaAtiva === 'materiais' && (
          <AbaMateriais INSTRUMENTOS={INSTRUMENTOS} adicionarMaterial={adicionarMaterial} erroMaterial={erroMaterial} materiaisCadastrados={materiaisCadastrados} novoMaterial={novoMaterial} removerMaterial={removerMaterial} salvandoMaterial={salvandoMaterial} setNovoMaterial={setNovoMaterial} />
        )}

        {abaAtiva === 'configuracoes' && (
          <AbaConfiguracoes INSTRUMENTOS={INSTRUMENTOS} adicionarInstrumento={adicionarInstrumento} cancelarEdicaoInstrumento={cancelarEdicaoInstrumento} editandoInstrumento={editandoInstrumento} erroInstrumento={erroInstrumento} fazerBackup={fazerBackup} formProprietario={formProprietario} handleImportarBackup={handleImportarBackup} iniciarEdicaoInstrumento={iniciarEdicaoInstrumento} instrumentosAberto={instrumentosAberto} mensagemImportacao={mensagemImportacao} mensagemProprietario={mensagemProprietario} novoInstrumento={novoInstrumento} removerInstrumento={removerInstrumento} restaurarInstrumentosPadrao={restaurarInstrumentosPadrao} salvandoInstrumento={salvandoInstrumento} salvandoProprietario={salvandoProprietario} salvarEdicaoInstrumento={salvarEdicaoInstrumento} salvarProprietario={salvarProprietario} setEditandoInstrumento={setEditandoInstrumento} setFormProprietario={setFormProprietario} setInstrumentosAberto={setInstrumentosAberto} setNovoInstrumento={setNovoInstrumento} turmasCadastradas={turmasCadastradas} />
        )}

        {abaAtiva === 'novo' && (
          <AbaNovoAgendamento LOCALIZACOES={LOCALIZACOES} dadosAluno={dadosAluno} erroAgendamento={erroAgendamento} handleAgendar={handleAgendar} instrumentoSelecionado={instrumentoSelecionado} instrumentosDoPolo={instrumentosDoPolo} mensagemSucesso={mensagemSucesso} poloSelecionado={poloSelecionado} salvandoAgendamento={salvandoAgendamento} setAbaAtiva={setAbaAtiva} setDadosAluno={setDadosAluno} setInstrumentoSelecionado={setInstrumentoSelecionado} setPoloSelecionado={setPoloSelecionado} setVagaSelecionada={setVagaSelecionada} souAdmin={souAdmin} vagaSelecionada={vagaSelecionada} vagasPorDia={vagasPorDia} />
        )}

        {abaAtiva === 'loginAluno' && (
          <AbaLoginAluno emailAluno={emailAluno} enviarResetSenha={enviarResetSenha} erroLoginAluno={erroLoginAluno} fazerLoginAluno={fazerLoginAluno} mensagemResetSenha={mensagemResetSenha} senhaAluno={senhaAluno} setAbaAtiva={setAbaAtiva} setEmailAluno={setEmailAluno} setErroLoginAluno={setErroLoginAluno} setSenhaAluno={setSenhaAluno} />
        )}

        {abaAtiva === 'loginIgreja' && (
          <AbaLoginIgreja emailIgreja={emailIgreja} enviarResetSenha={enviarResetSenha} erroLoginIgreja={erroLoginIgreja} fazerLoginIgreja={fazerLoginIgreja} mensagemResetSenha={mensagemResetSenha} senhaIgreja={senhaIgreja} setEmailIgreja={setEmailIgreja} setErroLoginIgreja={setErroLoginIgreja} setSenhaIgreja={setSenhaIgreja} />
        )}

        {abaAtiva === 'portal' && (
          <AbaPortalAluno souAluno={souAluno} LOCALIZACOES={LOCALIZACOES} avaliacoesCadastradas={avaliacoesCadastradas} dadosPix={dadosPix} diaDoAgendamento={diaDoAgendamento} erroPix={erroPix} fazerLogout={fazerLogout} gerandoPix={gerandoPix} loginCompartilhado={loginCompartilhado} materiaisCadastrados={materiaisCadastrados} meusAgendamentos={meusAgendamentos} meusInstrumentos={meusInstrumentos} pagarComPix={pagarComPix} pixEmAndamento={pixEmAndamento} presencasCadastradas={presencasCadastradas} proximaDataAula={proximaDataAula} saudacaoPortal={saudacaoPortal} setAbaAtiva={setAbaAtiva} setDadosPix={setDadosPix} setMensagemSucesso={setMensagemSucesso} setPixEmAndamento={setPixEmAndamento} usuario={usuario} />
        )}

        {abaAtiva === 'portalIgreja' && (
          <AbaPortalIgreja souIgreja={souIgreja} LOCALIZACOES={LOCALIZACOES} abrirReciboIgreja={abrirReciboIgreja} avaliacoesCadastradas={avaliacoesCadastradas} dadosPixIgreja={dadosPixIgreja} erroPixIgreja={erroPixIgreja} fazerLogout={fazerLogout} gerandoPixIgreja={gerandoPixIgreja} gerarPixIgreja={gerarPixIgreja} igrejaAlunoExpandido={igrejaAlunoExpandido} meusAlunosIgreja={meusAlunosIgreja} minhaIgreja={minhaIgreja} presencasCadastradas={presencasCadastradas} proximaDataAula={proximaDataAula} proximoVencimentoIgreja={proximoVencimentoIgreja} setAbaAtiva={setAbaAtiva} setDadosPixIgreja={setDadosPixIgreja} setIgrejaAlunoExpandido={setIgrejaAlunoExpandido} setIgrejaComPixAberto={setIgrejaComPixAberto} setMensagemSucesso={setMensagemSucesso} />
        )}

        {abaAtiva === 'login' && (
          <AbaLogin emailAdmin={emailAdmin} enviarResetSenha={enviarResetSenha} erroLogin={erroLogin} fazerLogin={fazerLogin} mensagemResetSenha={mensagemResetSenha} senhaAdmin={senhaAdmin} setAbaAtiva={setAbaAtiva} setEmailAdmin={setEmailAdmin} setErroLogin={setErroLogin} setSenhaAdmin={setSenhaAdmin} />
        )}
      </main>

      <ModalRecibo itemRecibo={itemRecibo} baixarPdfRecibo={baixarPdfRecibo} gerandoPdfRecibo={gerandoPdfRecibo} setItemRecibo={setItemRecibo} reciboRef={reciboRef} LOCALIZACOES={LOCALIZACOES} quantidadeAulasRecibo={quantidadeAulasRecibo} souAdmin={souAdmin} setQuantidadeAulasRecibo={setQuantidadeAulasRecibo} setValorRecibo={setValorRecibo} valorRecibo={valorRecibo} agendamentos={agendamentos} dadosProprietario={dadosProprietario} />

      <footer className="bg-white border-t border-slate-200 mt-8 py-4 text-center text-xs text-slate-500 print:hidden">
        Projeto Acordes de Davi &bull; Sistema Integrado com Firebase
      </footer>
    </div>
    </>
  );
}
