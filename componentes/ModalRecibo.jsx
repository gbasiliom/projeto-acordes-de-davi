import React from 'react';
import { Download, Printer } from 'lucide-react';
import { valorSugeridoRecibo, formatarBRL } from '../regras.mjs';

// Modal do recibo — extraído do App.jsx (etapa 3 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function ModalRecibo({ itemRecibo, baixarPdfRecibo, gerandoPdfRecibo, setItemRecibo, reciboRef, LOCALIZACOES, quantidadeAulasRecibo, souAdmin, setQuantidadeAulasRecibo, setValorRecibo, valorRecibo, agendamentos, dadosProprietario }) {
  return (
    <>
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
    </>
  );
}
