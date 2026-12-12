import React from 'react';
import { AlertTriangle, Clock, MapPin, Trash2 } from 'lucide-react';
import { nomeInstrumento } from '../constantes.mjs';

// Aba "horarios" — extraída do App.jsx (etapa 2 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function AbaHorarios({ INSTRUMENTOS, LOCALIZACOES, adicionarPolo, adicionarTurma, avisoTurma, cancelarEdicaoPolo, editandoPolo, erroPolo, erroTurma, iniciarEdicaoPolo, novaTurma, novoPolo, removerHorarioDaTurma, removerPolo, removerTurma, restaurarGradePadrao, restaurarPolosPadrao, salvandoPolo, salvandoTurma, salvarEdicaoPolo, setEditandoPolo, setNovaTurma, setNovoPolo, turmasCadastradas, vagasOcupadas }) {
  return (
          <div className="space-y-6 max-w-4xl mx-auto">
            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                    <MapPin className="w-6 h-6 text-emerald-600" /> Polos de Ensino
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">Crie, renomeie ou remova os polos que aparecem pros alunos escolherem.</p>
                </div>
                <button
                  onClick={restaurarPolosPadrao}
                  className="text-xs font-semibold text-emerald-700 border border-emerald-200 px-3 py-2 rounded-lg hover:bg-emerald-50 transition shrink-0"
                >
                  Restaurar polos padrão
                </button>
              </div>

              {erroPolo && (
                <div className="mb-4 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{erroPolo}</span>
                </div>
              )}

              <form onSubmit={adicionarPolo} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end bg-slate-50 p-4 rounded-lg border border-slate-200 mb-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Nome do Polo</label>
                  <input
                    type="text"
                    value={novoPolo.nome}
                    onChange={(e) => setNovoPolo({ ...novoPolo, nome: e.target.value })}
                    placeholder="Ex: Praia Bonita"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Descrição (opcional)</label>
                  <input
                    type="text"
                    value={novoPolo.descricao}
                    onChange={(e) => setNovoPolo({ ...novoPolo, descricao: e.target.value })}
                    placeholder="Ex: Aulas de violão às quartas, à tarde"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Início das aulas</label>
                  <input
                    type="date"
                    value={novoPolo.dataInicioAulas}
                    onChange={(e) => setNovoPolo({ ...novoPolo, dataInicioAulas: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <button
                    type="submit"
                    disabled={salvandoPolo}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition shadow-sm disabled:opacity-60"
                  >
                    {salvandoPolo ? 'Salvando...' : 'Adicionar Polo'}
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                {LOCALIZACOES.map((polo) => (
                  <div key={polo.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    {editandoPolo?.id === polo.id ? (
                      <form onSubmit={salvarEdicaoPolo} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                        <input
                          type="text"
                          value={editandoPolo.nome}
                          onChange={(e) => setEditandoPolo({ ...editandoPolo, nome: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                        />
                        <input
                          type="text"
                          value={editandoPolo.descricao}
                          onChange={(e) => setEditandoPolo({ ...editandoPolo, descricao: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                        />
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">Início das aulas</label>
                          <input
                            type="date"
                            value={editandoPolo.dataInicioAulas}
                            onChange={(e) => setEditandoPolo({ ...editandoPolo, dataInicioAulas: e.target.value })}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                        <div className="flex gap-2">
                          <button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 rounded-lg text-xs font-semibold transition">Salvar</button>
                          <button type="button" onClick={cancelarEdicaoPolo} className="bg-slate-200 hover:bg-slate-300 text-slate-700 px-3 py-2 rounded-lg text-xs font-semibold transition">Cancelar</button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-slate-800">{polo.nome}</p>
                          <p className="text-xs text-slate-500">{polo.descricao || 'Sem descrição'}</p>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {turmasCadastradas.filter(t => t.local === polo.id).length} turma(s) cadastrada(s)
                            {' · '}
                            {polo.dataInicioAulas
                              ? `Aulas a partir de ${new Date(`${polo.dataInicioAulas}T00:00:00`).toLocaleDateString('pt-BR')}`
                              : 'Data de início das aulas não definida (necessária pra Pauta por data)'}
                          </p>
                        </div>
                        <div className="flex gap-2 shrink-0">
                          <button
                            onClick={() => iniciarEdicaoPolo(polo)}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-medium transition"
                          >
                            Editar
                          </button>
                          <button
                            onClick={() => removerPolo(polo)}
                            className="bg-red-50 hover:bg-red-100 text-red-600 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Remover
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                {LOCALIZACOES.length === 0 && (
                  <div className="text-center py-8 bg-slate-50 rounded-lg border border-dashed border-slate-300">
                    <MapPin className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                    <p className="text-slate-500 font-medium text-sm">Nenhum polo cadastrado ainda.</p>
                    <p className="text-xs text-slate-400 mt-1">Clique em "Restaurar polos padrão" ou crie o primeiro polo no formulário acima.</p>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                    <Clock className="w-6 h-6 text-emerald-600" /> Grade de Horários
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">Só você cria, edita ou remove turmas aqui. Os alunos só escolhem entre o que já está cadastrado.</p>
                </div>
                <button
                  onClick={restaurarGradePadrao}
                  className="text-xs font-semibold text-emerald-700 border border-emerald-200 px-3 py-2 rounded-lg hover:bg-emerald-50 transition shrink-0"
                >
                  Restaurar grade padrão
                </button>
              </div>

              {erroTurma && (
                <div className="mb-4 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{erroTurma}</span>
                </div>
              )}
              {avisoTurma && (
                <div className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-700 p-3 rounded-lg text-xs flex items-center gap-2">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>{avisoTurma}</span>
                </div>
              )}

              <form onSubmit={adicionarTurma} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end bg-slate-50 p-4 rounded-lg border border-slate-200">
                <div className="lg:col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Polo</label>
                  <select
                    value={novaTurma.local}
                    onChange={(e) => setNovaTurma({ ...novaTurma, local: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                  >
                    {LOCALIZACOES.map(l => <option key={l.id} value={l.id}>{l.nome}</option>)}
                  </select>
                </div>
                <div className="lg:col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Instrumento</label>
                  <select
                    value={novaTurma.instrumento}
                    onChange={(e) => setNovaTurma({ ...novaTurma, instrumento: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                  >
                    {INSTRUMENTOS.map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
                  </select>
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Dia / Grupo</label>
                  <input
                    type="text"
                    value={novaTurma.dia}
                    onChange={(e) => setNovaTurma({ ...novaTurma, dia: e.target.value })}
                    placeholder="Ex: Terça-feira, Sexta (Quinzenal)"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Início</label>
                  <input
                    type="time"
                    value={novaTurma.inicio}
                    onChange={(e) => setNovaTurma({ ...novaTurma, inicio: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Fim</label>
                  <input
                    type="time"
                    value={novaTurma.fim}
                    onChange={(e) => setNovaTurma({ ...novaTurma, fim: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Bloco (min)</label>
                  <input
                    type="number"
                    min={10}
                    step={5}
                    value={novaTurma.duracao}
                    onChange={(e) => setNovaTurma({ ...novaTurma, duracao: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="lg:col-span-6">
                  <button
                    type="submit"
                    disabled={salvandoTurma}
                    className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition shadow-sm disabled:opacity-60"
                  >
                    {salvandoTurma ? 'Salvando...' : 'Adicionar Turma'}
                  </button>
                </div>
              </form>
              <p className="text-xs text-slate-400 mt-2">
                Se já existe uma turma com esse mesmo polo + instrumento + dia, os horários novos entram dentro dela — não cria uma turma duplicada. Pra um dia com intervalo (ex: almoço), pode preencher esse formulário de novo com o mesmo nome de dia e o outro intervalo de horário — os dois entram na mesma turma automaticamente.
              </p>
            </div>

            {LOCALIZACOES.map((local) => {
              const turmasDoLocal = turmasCadastradas.filter(t => t.local === local.id);
              if (turmasDoLocal.length === 0) return null;
              return (
                <div key={local.id} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                  <h3 className="font-bold text-slate-800 mb-3 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-emerald-600" /> {local.nome}
                  </h3>
                  <div className="space-y-2">
                    {turmasDoLocal.map((t) => (
                      <div key={t.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                        <div className="flex items-center justify-between gap-3 mb-2">
                          <div>
                            <span className="text-xs font-semibold uppercase text-emerald-700">{nomeInstrumento(t.instrumento, INSTRUMENTOS)}</span>
                            <p className="text-sm font-bold text-slate-800">{t.dia}</p>
                            <p className="text-xs text-slate-500">
                              {t.horarios?.[0]?.label?.split(' - ')[0]} até {t.horarios?.[t.horarios.length - 1]?.label?.split(' - ')[1]} · {t.horarios?.length || 0} vaga(s)
                            </p>
                          </div>
                          <button
                            onClick={() => removerTurma(t.id)}
                            className="bg-red-50 hover:bg-red-100 text-red-600 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Remover turma inteira
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200">
                          {(t.horarios || []).map((h) => {
                            const idVaga = `vaga-${t.local}-${t.instrumento}-${t.dia}-${h.value}`;
                            const ocupado = vagasOcupadas.includes(idVaga);
                            return (
                              <button
                                key={h.value}
                                onClick={() => removerHorarioDaTurma(t, h.value)}
                                title={ocupado ? 'Já tem aluno agendado neste horário' : 'Remover só este horário'}
                                className={`group inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border transition ${
                                  ocupado
                                    ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-red-50 hover:border-red-200 hover:text-red-600'
                                }`}
                              >
                                {h.label}
                                <Trash2 className="w-3 h-3 opacity-50 group-hover:opacity-100" />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}

            {turmasCadastradas.length === 0 && (
              <div className="text-center py-12 bg-white rounded-xl border border-dashed border-slate-300 p-6">
                <Clock className="w-12 h-12 text-slate-300 mx-auto mb-2" />
                <p className="text-slate-500 font-medium">Nenhuma turma cadastrada ainda.</p>
                <p className="text-xs text-slate-400 mt-1">Clique em "Restaurar grade padrão" acima ou crie a primeira turma no formulário.</p>
              </div>
            )}
          </div>
  );
}
