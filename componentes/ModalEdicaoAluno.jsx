import React from 'react';
import { Pencil } from 'lucide-react';
import { nomeInstrumento } from '../constantes.mjs';
import { formatarDataCalendario } from '../regras.mjs';

// Modal de edição de aluno — extraído do App.jsx (etapa 3 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function ModalEdicaoAluno({ editandoAluno, salvarEdicaoAluno, cancelarEdicaoAluno, setEditandoAluno, LOCALIZACOES, INSTRUMENTOS, turmasCadastradas, vagasOcupadas, novaAvaliacao, setNovaAvaliacao, salvandoAvaliacao, adicionarAvaliacao, avaliacoesCadastradas, avaliacaoEmEdicao, setAvaliacaoEmEdicao, salvarEdicaoAvaliacao, removerAvaliacao, erroEdicaoAluno, salvandoEdicaoAluno }) {
  return (
    <>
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
    </>
  );
}
