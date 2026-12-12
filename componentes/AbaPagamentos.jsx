import React from 'react';
import { DollarSign, MapPin, Printer } from 'lucide-react';
import { VALOR_PACOTE_PADRAO_OUTROS, VALOR_PACOTE_POR_POLO, formatarBRL, numParcelasDoPolo, paraDataLocal } from '../regras.mjs';

// Aba "pagamentos" — extraída do App.jsx (etapa 2 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function AbaPagamentos({ LOCALIZACOES, abrirReciboIgreja, agendamentos, alterarDataPagamentoIgreja, alterarDataPagamentoParcelaIgreja, alterarFormaPagamentoIgreja, alterarTipoPagamento, alterarValorCombinadoIgreja, alterarValorParcelaIgreja, alternarPagamentoIgreja, alternarPagamentoParcelaIgreja, criarRegistroPacotePolo, definirTipoPagamentoPorPolo, filtroLocalPagamentos, igrejasCadastradas, proximoVencimentoIgreja, renderCardPagamento, setFiltroLocalPagamentos }) {
  return (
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
              const pacoteFiltrados = agendamentos.filter(item => (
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
                              )}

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
              const individuaisFiltrados = agendamentos.filter(item => (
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
  );
}
