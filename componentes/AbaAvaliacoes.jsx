import React from 'react';
import { Star } from 'lucide-react';
import { formatarHorario } from '../utilitarios.mjs';

// Aba "avaliacoes" — extraída do App.jsx (etapa 2 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function AbaAvaliacoes({ LOCALIZACOES, abrirAvaliacoesDoAluno, agendamentos, avaliacoesCadastradas, diaDoAgendamento, poloAvaliacoesFiltro, setPoloAvaliacoesFiltro }) {
  return (
          <div className="space-y-4 bg-white p-6 rounded-xl shadow-sm border border-slate-200">
            <div>
              <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                <Star className="w-6 h-6 text-emerald-600" /> Avaliações de Desempenho
              </h2>
              <p className="text-xs text-slate-500 mt-1">Escolha o polo, depois clique no aluno pra ver ou adicionar uma avaliação.</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Filtrar por Polo</label>
              <select
                value={poloAvaliacoesFiltro}
                onChange={(e) => setPoloAvaliacoesFiltro(e.target.value)}
                className="w-full sm:w-72 px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
              >
                <option value="todos">Todos os Polos</option>
                {LOCALIZACOES.map(l => (
                  <option key={l.id} value={l.id}>{l.nome}</option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase bg-slate-50">
                    <th className="p-3">Aluno</th>
                    <th className="p-3">Polo / Instrumento</th>
                    <th className="p-3">Horário</th>
                    <th className="p-3 text-right">Avaliações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {agendamentos
                    .filter(item => poloAvaliacoesFiltro === 'todos' || item.local === poloAvaliacoesFiltro)
                    .sort((a, b) =>
                      (a.horario || '').localeCompare(b.horario || '') ||
                      (a.dia || '').localeCompare(b.dia || '') ||
                      (a.nome || '').localeCompare(b.nome || '')
                    )
                    .map((item) => {
                      const qtdAvaliacoes = avaliacoesCadastradas.filter(a => a.agendamentoId === item.id).length;
                      return (
                        <tr key={item.id} className="hover:bg-slate-50 transition">
                          <td className="p-3">
                            <div className="font-bold text-slate-800">{item.nome}</div>
                          </td>
                          <td className="p-3">
                            <div className="text-xs font-semibold uppercase text-emerald-700">
                              {LOCALIZACOES.find(l => l.id === item.local)?.nome}
                            </div>
                            <div className="text-xs capitalize text-slate-500">{item.instrumento}</div>
                          </td>
                          <td className="p-3 text-xs text-slate-600">
                            {formatarHorario({ ...item, dia: diaDoAgendamento(item) })}
                          </td>
                          <td className="p-3 text-right">
                            <button
                              onClick={() => abrirAvaliacoesDoAluno(item)}
                              className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1"
                            >
                              <Star className="w-3.5 h-3.5" /> Ver avaliações{qtdAvaliacoes > 0 ? ` (${qtdAvaliacoes})` : ''}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
  );
}
