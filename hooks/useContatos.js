import { useMemo } from 'react';
import { normalizarTelefoneContato, baixarArquivoTexto, gerarConteudoVcf, formatarTelefoneExibicao } from '../utilitarios.mjs';
import { normalizarTexto } from '../regras.mjs';
import { carregarBibliotecasPdf } from '../pdf.js';

// Hook de exportação de contatos (VCF e PDF) — extraído do App.jsx (etapa 3 da divisão), sem mudar comportamento:
// estado e handlers deste domínio, recebendo por parâmetro o que vem de fora dele.
export default function useContatos({ agendamentos, LOCALIZACOES }) {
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

  const gerarPdfListaContatos = async (tituloArquivo, grupos) => {
    const { jsPDF } = await carregarBibliotecasPdf();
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

  return { contatosUnicosPorPolo, exportarContatosPolo, exportarContatosTodosPolos, gerarPdfListaContatos, exportarContatosPdfPolo, exportarContatosPdfTodosPolos };
}
