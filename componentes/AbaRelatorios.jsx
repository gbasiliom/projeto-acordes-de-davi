import React from 'react';
import { Download, FileText } from 'lucide-react';
import { baixarCsv } from '../utilitarios.mjs';

// Aba "relatorios" — extraída do App.jsx (etapa 2 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function AbaRelatorios({ INSTRUMENTOS, LOCALIZACOES, abaRelatorio, baixarPdfElemento, gerandoPdfRelatorio, relatorioChamadaAgregado, relatorioConteudoRef, relatorioFinanceiroMensal, relatorioGeralAlunos, relatorioInstrumentoFiltro, relatorioMesFiltro, relatorioPagamentosFlat, relatorioPoloFiltro, setAbaRelatorio, setRelatorioInstrumentoFiltro, setRelatorioMesFiltro, setRelatorioPoloFiltro }) {
  return (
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
                {(abaRelatorio === 'financeiro' || abaRelatorio === 'chamada') && (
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
  );
}
