// Gerador de PDF (jsPDF + html2canvas) só é baixado quando alguém clica em baixar um
// PDF — fora do carregamento inicial, que fica bem mais leve.
let bibliotecasPdf = null;
export const carregarBibliotecasPdf = async () => {
  if (!bibliotecasPdf) {
    const [jspdf, html2canvas] = await Promise.all([import('jspdf'), import('html2canvas')]);
    bibliotecasPdf = { jsPDF: jspdf.jsPDF, html2canvas: html2canvas.default };
  }
  return bibliotecasPdf;
};
