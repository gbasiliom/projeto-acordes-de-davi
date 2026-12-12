import React from 'react';
import { PlusCircle } from 'lucide-react';
import { nomeInstrumento } from '../constantes.mjs';

// Modal de adicionar horário — extraído do App.jsx (etapa 3 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function ModalAdicionarHorario({ adicionandoHorarioPara, salvarAdicaoHorario, cancelarAdicaoHorario, novoHorarioForm, setNovoHorarioForm, LOCALIZACOES, INSTRUMENTOS, turmasCadastradas, vagasOcupadas, erroAdicaoHorario, salvandoAdicaoHorario }) {
  return (
    <>
        {/* Janela de "mais um horário" pro aluno já cadastrado — mesma ideia da janela de
            edição acima (fora da tabela, abre por cima de qualquer aba). Não pede e-mail
            nem senha: o uid já vem do agendamento que a coordenação clicou, então essa aula
            nova cai no MESMO login que o aluno já usa. */}
        {adicionandoHorarioPara && (
          <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
              <form onSubmit={salvarAdicaoHorario} className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                    <PlusCircle className="w-5 h-5 text-emerald-600" /> Adicionar horário
                  </h3>
                  <button
                    type="button"
                    onClick={cancelarAdicaoHorario}
                    className="text-slate-400 hover:text-slate-600 text-sm font-bold"
                  >
                    ✕
                  </button>
                </div>

                <p className="text-xs text-slate-500 -mt-2">
                  Pra <span className="font-semibold text-slate-700">{adicionandoHorarioPara.nome}</span> — esse aluno
                  continua com o mesmo login de antes; só entra uma aula a mais pra ele.
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Polo</label>
                    <select
                      value={novoHorarioForm.local}
                      onChange={(e) => setNovoHorarioForm({ ...novoHorarioForm, local: e.target.value, dia: '', horarioValue: '' })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="">Selecione...</option>
                      {LOCALIZACOES.map((polo) => (
                        <option key={polo.id} value={polo.id}>{polo.nome}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Instrumento</label>
                    <select
                      value={novoHorarioForm.instrumento}
                      onChange={(e) => setNovoHorarioForm({ ...novoHorarioForm, instrumento: e.target.value, dia: '', horarioValue: '' })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="">Selecione...</option>
                      {INSTRUMENTOS.map((inst) => (
                        <option key={inst.id} value={inst.id}>{nomeInstrumento(inst.id)}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {(() => {
                  const turmasDoPoloInstrumento = turmasCadastradas.filter(
                    (t) => t.local === novoHorarioForm.local && t.instrumento === novoHorarioForm.instrumento
                  );
                  const turmaEscolhida = turmasDoPoloInstrumento.find((t) => t.dia === novoHorarioForm.dia);
                  const horariosDaTurma = turmaEscolhida?.horarios || [];
                  return (
                    <div className="grid grid-cols-1 gap-3 pt-1">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Turma (dia)</label>
                        <select
                          value={novoHorarioForm.dia}
                          onChange={(e) => setNovoHorarioForm({ ...novoHorarioForm, dia: e.target.value, horarioValue: '' })}
                          disabled={!novoHorarioForm.local || !novoHorarioForm.instrumento}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100"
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
                          value={novoHorarioForm.horarioValue}
                          onChange={(e) => setNovoHorarioForm({ ...novoHorarioForm, horarioValue: e.target.value })}
                          disabled={!novoHorarioForm.dia}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100"
                        >
                          <option value="">Selecione o horário...</option>
                          {horariosDaTurma.map((h) => {
                            const idVaga = `vaga-${novoHorarioForm.local}-${novoHorarioForm.instrumento}-${novoHorarioForm.dia}-${h.value}`;
                            const ocupado = vagasOcupadas.includes(idVaga);
                            return (
                              <option key={h.value} value={h.value} disabled={ocupado}>
                                {h.label}{ocupado ? ' (ocupado)' : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>
                  );
                })()}

                {erroAdicaoHorario && (
                  <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-3 py-2">
                    {erroAdicaoHorario}
                  </div>
                )}

                <div className="flex gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={salvandoAdicaoHorario}
                    className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-4 py-2 rounded-lg text-sm font-bold transition"
                  >
                    {salvandoAdicaoHorario ? 'Salvando...' : 'Adicionar horário'}
                  </button>
                  <button
                    type="button"
                    onClick={cancelarAdicaoHorario}
                    disabled={salvandoAdicaoHorario}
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
