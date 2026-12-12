import React from 'react';
import { Star, Pencil } from 'lucide-react';
import { formatarDataCalendario } from '../regras.mjs';

// Modal de avaliações do aluno — extraído do App.jsx (etapa 3 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function ModalAvaliacoesAluno({ avaliandoAluno, fecharAvaliacoesDoAluno, anotacoesIA, setAnotacoesIA, gerandoComIA, gerarAvaliacaoComIA, erroIA, novaAvaliacao, setNovaAvaliacao, salvandoAvaliacao, adicionarAvaliacao, avaliacoesCadastradas, avaliacaoEmEdicao, setAvaliacaoEmEdicao, salvarEdicaoAvaliacao, removerAvaliacao }) {
  return (
    <>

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
    </>
  );
}
