import { useState, useRef, useEffect, useMemo } from 'react';
import { addDoc, collection, deleteDoc, doc, setDoc, runTransaction, updateDoc } from 'firebase/firestore';
import { db } from '../firebase.js';
import { valorSugeridoRecibo, VALOR_PACOTE_POR_POLO, VALOR_PACOTE_PADRAO_OUTROS, calcularCobrancasPorChamada } from '../regras.mjs';
import { carregarBibliotecasPdf } from '../pdf.js';

// Hook financeiro (despesas, metas, pagamentos, recibos e Pix) — extraído do App.jsx (etapa 3 da divisão), sem mudar comportamento:
// estado e handlers deste domínio, recebendo por parâmetro o que vem de fora dele.
export default function useFinanceiro({ usuario, agendamentos, LOCALIZACOES, proprietarioCarregadoRef, souAdmin, proprietarioCarregado, presencasCadastradas, cobrancasPagas }) {
  // Pix (QR code) de uma cobrança por chamada: { id, qrCode, qrCodeBase64, valor }.
  const [pixCobranca, setPixCobranca] = useState(null);

  const [gerandoPixCobranca, setGerandoPixCobranca] = useState(null);

  const [novaDespesa, setNovaDespesa] = useState({ data: '', descricao: '', valor: '', categoria: '', poloId: '' });

  const [salvandoDespesa, setSalvandoDespesa] = useState(false);

  const [novaMeta, setNovaMeta] = useState({ poloId: '', mes: '', valorMeta: '' });

  const [salvandoMeta, setSalvandoMeta] = useState(false);

  const [gerandoPdfRelatorio, setGerandoPdfRelatorio] = useState(false);

  const [filtroLocalPagamentos, setFiltroLocalPagamentos] = useState('todos');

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
      const { jsPDF, html2canvas } = await carregarBibliotecasPdf();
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
      const { jsPDF, html2canvas } = await carregarBibliotecasPdf();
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

  // Valor combinado é o que vira a cobrança via Pix online (botão "Pagar com Pix" no
  // Portal do Aluno) — fica separado do valor do recibo pra você poder ajustar/confirmar
  // antes de liberar a cobrança pro aluno pagar sozinho.
  const alterarValorCombinado = async (id, novoValor) => {
    try {
      const valor = novoValor === '' ? null : Number(novoValor);
      await updateDoc(doc(db, 'agendamentos', id), { valorCombinado: valor });
    } catch (err) {
      console.error('Erro ao alterar valor combinado:', err);
      alert('Erro ao salvar o valor combinado.');
    }
  };

  // Preço por aula combinado com este aluno (individual) — quando preenchido, manda
  // na cobrança por chamada e na sugestão de recibo, no lugar do valor padrão do polo
  // (e da antiga lista de nomes de São Luiz). Vazio = valor padrão do polo.
  const alterarValorAulaCombinado = async (id, novoValor) => {
    try {
      const valor = novoValor === '' ? null : Number(novoValor);
      await updateDoc(doc(db, 'agendamentos', id), { valorAulaCombinado: valor });
    } catch (err) {
      console.error('Erro ao alterar valor da aula combinado:', err);
      alert('Erro ao salvar o valor da aula combinado.');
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

  // Cobranças por chamada (Mata Fria, São Luís, Tabernáculo, Água Limpa) — derivadas das
  // presenças marcadas. Ver REGRAS_COBRANCA.
  const cobrancasPorChamada = useMemo(() => calcularCobrancasPorChamada({
    agendamentos,
    presencas: presencasCadastradas,
    pagas: cobrancasPagas,
    nomePolo: (localId) => LOCALIZACOES.find(l => l.id === localId)?.nome || localId
  }), [agendamentos, presencasCadastradas, cobrancasPagas]);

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
        valor: cobranca.valor,
        periodo: cobranca.periodo,
        vencimento: cobranca.vencimento || null,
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

  return { pixCobranca, setPixCobranca, gerandoPixCobranca, setGerandoPixCobranca, novaDespesa, setNovaDespesa, salvandoDespesa, setSalvandoDespesa, novaMeta, setNovaMeta, salvandoMeta, setSalvandoMeta, gerandoPdfRelatorio, setGerandoPdfRelatorio, filtroLocalPagamentos, setFiltroLocalPagamentos, itemRecibo, setItemRecibo, quantidadeAulasRecibo, setQuantidadeAulasRecibo, valorRecibo, setValorRecibo, gerandoPdfRecibo, setGerandoPdfRecibo, reciboRef, pixEmAndamento, setPixEmAndamento, dadosPix, setDadosPix, erroPix, setErroPix, gerandoPix, setGerandoPix, adicionarDespesa, removerDespesa, adicionarOuAtualizarMeta, removerMeta, dispararReciboAutomatico, garantirNumeroRecibo, alternarPagamento, alterarTipoPagamento, alterarFormaPagamento, alterarDataPagamento, definirTipoPagamentoPorPolo, abrirRecibo, abrirReciboIgreja, baixarPdfRecibo, baixarPdfElemento, alterarValorCombinado, alterarValorAulaCombinado, pagarComPix, valorAutoPreenchidoRef, cobrancasPorChamada, alternarCobrancaPaga, gerarPixCobranca };
}
