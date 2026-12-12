import React from 'react';
import { AlertTriangle, Calendar, CheckCircle, Clock, MapPin } from 'lucide-react';

// Aba "novo" — extraída do App.jsx (etapa 2 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function AbaNovoAgendamento({ LOCALIZACOES, dadosAluno, erroAgendamento, handleAgendar, instrumentoSelecionado, instrumentosDoPolo, mensagemSucesso, poloSelecionado, salvandoAgendamento, setAbaAtiva, setDadosAluno, setInstrumentoSelecionado, setPoloSelecionado, setVagaSelecionada, souAdmin, vagaSelecionada, vagasPorDia }) {
  return (
          <div className="bg-white p-6 sm:p-8 rounded-xl shadow-sm border border-slate-200 max-w-3xl mx-auto">
            <h2 className="text-xl font-bold text-slate-800 mb-6 pb-4 border-b border-slate-100 flex items-center gap-2">
              <Calendar className="w-6 h-6 text-emerald-600" /> Cadastro e Agendamento
            </h2>

            {mensagemSucesso && (
              <div className="mb-6 bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 rounded-lg text-sm flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>{mensagemSucesso}</span>
              </div>
            )}

            {erroAgendamento && (
              <div className="mb-6 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-sm flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <span>{erroAgendamento}</span>
              </div>
            )}

            <form onSubmit={handleAgendar} className="space-y-8">

              {/* Passo 1: Polo */}
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
                  <span className="bg-emerald-600 text-white w-5 h-5 rounded-full inline-flex items-center justify-center text-xs">1</span>
                  Selecione o Polo de Ensino
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {LOCALIZACOES.map((local) => (
                    <div
                      key={local.id}
                      onClick={() => { setPoloSelecionado(local.id); setInstrumentoSelecionado(''); setVagaSelecionada(''); }}
                      className={`cursor-pointer rounded-lg border-2 p-4 flex flex-col items-center text-center transition-all ${poloSelecionado === local.id ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-sm' : 'border-slate-200 hover:border-emerald-300 text-slate-600'}`}
                    >
                      <MapPin className={`w-6 h-6 mb-1 ${poloSelecionado === local.id ? 'text-emerald-600' : 'text-slate-400'}`} />
                      <span className="font-bold text-sm">{local.nome}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Passo 2: Instrumento */}
              {poloSelecionado && (
                <div>
                  <label className="block text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
                    <span className="bg-emerald-600 text-white w-5 h-5 rounded-full inline-flex items-center justify-center text-xs">2</span>
                    Turma / Instrumento
                  </label>
                  <div className={`grid grid-cols-1 gap-3 ${instrumentosDoPolo.length >= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
                    {instrumentosDoPolo.map((inst) => (
                      <div
                        key={inst.id}
                        onClick={() => { setInstrumentoSelecionado(inst.id); setVagaSelecionada(''); }}
                        className={`cursor-pointer rounded-lg border-2 p-4 flex flex-col items-center transition-all ${instrumentoSelecionado === inst.id ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-sm' : 'border-slate-200 hover:border-emerald-300 text-slate-600'}`}
                      >
                        <inst.Icone className="w-6 h-6" />
                        <span className="mt-1 font-bold text-sm">{inst.nome}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Passo 3: Dia e horário */}
              {poloSelecionado && instrumentoSelecionado && (
                <div>
                  <label className="block text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
                    <span className="bg-emerald-600 text-white w-5 h-5 rounded-full inline-flex items-center justify-center text-xs">3</span>
                    Escolha o Dia e Horário Disponível
                  </label>
                  <div className="space-y-4">
                    {Object.keys(vagasPorDia).map((dia) => (
                      <div key={dia} className="border border-slate-200 rounded-lg overflow-hidden">
                        <div className="bg-slate-50 px-4 py-2 text-sm font-bold text-slate-700 border-b border-slate-200 flex justify-between items-center">
                          {dia}
                          {dia.includes('Quinzenal') && (
                            <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full uppercase tracking-wide">A cada 15 dias</span>
                          )}
                        </div>
                        <div className="p-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                          {vagasPorDia[dia].map((vaga) => (
                            <button
                              key={vaga.id}
                              type="button"
                              disabled={vaga.ocupada}
                              onClick={() => setVagaSelecionada(vaga.id)}
                              className={`py-2 px-2 rounded-md text-xs font-medium flex flex-col items-center border transition-all
                                ${vaga.ocupada ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed' :
                                  vagaSelecionada === vaga.id ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm' :
                                  'bg-white text-slate-700 border-slate-300 hover:border-emerald-500 hover:text-emerald-700'}`}
                            >
                              <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {vaga.horarioLabel}</span>
                              {vaga.ocupada && <span className="mt-0.5 text-[10px] font-bold text-red-400">Reservado</span>}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Passo 4: Dados do aluno */}
              {vagaSelecionada && (
                <div className="bg-slate-50 p-5 rounded-lg border border-slate-200">
                  <label className="block text-sm font-bold text-slate-800 mb-4 flex items-center gap-2">
                    <span className="bg-emerald-600 text-white w-5 h-5 rounded-full inline-flex items-center justify-center text-xs">4</span>
                    Dados do Aluno
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Nome Completo</label>
                      <input
                        type="text"
                        required
                        value={dadosAluno.nome}
                        onChange={(e) => setDadosAluno({ ...dadosAluno, nome: e.target.value })}
                        placeholder="Ex: João da Silva"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Telefone / WhatsApp</label>
                      <input
                        type="text"
                        value={dadosAluno.telefone}
                        onChange={(e) => setDadosAluno({ ...dadosAluno, telefone: e.target.value })}
                        placeholder="(35) 99999-9999"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">E-mail</label>
                      <input
                        type="email"
                        required
                        value={dadosAluno.email}
                        onChange={(e) => setDadosAluno({ ...dadosAluno, email: e.target.value })}
                        placeholder="joao@email.com"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Senha de Acesso (Portal do Aluno)</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={dadosAluno.senha}
                        onChange={(e) => setDadosAluno({ ...dadosAluno, senha: e.target.value })}
                        placeholder="Mínimo 6 caracteres"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 mt-3">
                    Já tem cadastro? Usa o mesmo e-mail e senha aqui pra agendar outra aula na mesma conta.
                  </p>
                </div>
              )}

              <div className="pt-2 flex gap-3">
                {vagaSelecionada && (
                  <button
                    type="submit"
                    disabled={salvandoAgendamento}
                    className="flex-1 bg-emerald-600 text-white font-bold py-2.5 rounded-lg text-sm hover:bg-emerald-700 transition shadow-sm disabled:opacity-60"
                  >
                    {salvandoAgendamento ? 'Agendando...' : 'Confirmar Vaga e Agendar'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAbaAtiva(souAdmin ? 'gerenciar' : 'painel')}
                  className="px-4 py-2.5 border border-slate-300 text-slate-600 font-medium rounded-lg text-sm hover:bg-slate-50 transition"
                >
                  Voltar
                </button>
              </div>
            </form>
          </div>
  );
}
