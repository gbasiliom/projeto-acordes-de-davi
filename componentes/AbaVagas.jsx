import React from 'react';
import { ClipboardList, MapPin } from 'lucide-react';
import { nomeInstrumento } from '../constantes.mjs';

// Aba "vagas" — extraída do App.jsx (etapa 2 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function AbaVagas({ INSTRUMENTOS, LOCALIZACOES, corrigirVagas, diagnosticoVagas, relatorioVagas, souAdmin }) {
  return (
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
  );
}
