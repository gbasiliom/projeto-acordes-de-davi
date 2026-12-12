import React from 'react';
import { FUNCOES_BANDA } from '../constantes.mjs';
import { MapPin, PlusCircle, Trash2, Users } from 'lucide-react';

// Aba "banda" — extraída do App.jsx (etapa 2 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function AbaBanda({ LOCALIZACOES, adicionarIntegranteBanda, alterarIntegranteBanda, formNovoIntegranteBanda, removerIntegranteBanda, setFormNovoIntegranteBanda }) {
  return (
          <div className="space-y-6 max-w-4xl mx-auto">
            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                <Users className="w-6 h-6 text-emerald-600" /> Integrantes da Banda
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Lista de gestão própria (nome + função) por polo — aparece também no Portal do Aluno e no Portal da Igreja daquele polo. Não precisa ter cadastro de aluno pra entrar aqui.
              </p>
            </div>

            {LOCALIZACOES.map((polo) => {
              const integrantes = polo.integrantesBanda || [];
              const rascunho = formNovoIntegranteBanda[polo.id] || { nome: '', funcao: FUNCOES_BANDA[0] };
              return (
                <div key={polo.id} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                  <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-emerald-600" /> {polo.nome}
                    </h3>
                    <span className="text-xs px-2.5 py-1 rounded-full font-semibold bg-slate-100 text-slate-500">
                      {integrantes.length} integrante{integrantes.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  {integrantes.length === 0 ? (
                    <p className="text-xs text-slate-400 italic mb-4">Nenhum integrante cadastrado nesse polo ainda.</p>
                  ) : (
                    <div className="space-y-2 mb-4">
                      {integrantes.map((integrante) => (
                        <div key={integrante.id} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50">
                          <input
                            type="text"
                            value={integrante.nome}
                            onChange={(e) => alterarIntegranteBanda(polo.id, integrante.id, 'nome', e.target.value)}
                            className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                          />
                          <select
                            value={integrante.funcao}
                            onChange={(e) => alterarIntegranteBanda(polo.id, integrante.id, 'funcao', e.target.value)}
                            className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                          >
                            {FUNCOES_BANDA.map((f) => <option key={f} value={f}>{f}</option>)}
                          </select>
                          <button
                            type="button"
                            onClick={() => removerIntegranteBanda(polo.id, integrante.id)}
                            className="bg-red-50 hover:bg-red-100 text-red-600 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center justify-center gap-1 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Remover
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-3 border-t border-slate-100">
                    <input
                      type="text"
                      value={rascunho.nome}
                      onChange={(e) => setFormNovoIntegranteBanda({ ...formNovoIntegranteBanda, [polo.id]: { ...rascunho, nome: e.target.value } })}
                      placeholder="Nome do novo integrante"
                      className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                    />
                    <select
                      value={rascunho.funcao}
                      onChange={(e) => setFormNovoIntegranteBanda({ ...formNovoIntegranteBanda, [polo.id]: { ...rascunho, funcao: e.target.value } })}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                    >
                      {FUNCOES_BANDA.map((f) => <option key={f} value={f}>{f}</option>)}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        adicionarIntegranteBanda(polo.id, rascunho.nome, rascunho.funcao);
                        setFormNovoIntegranteBanda({ ...formNovoIntegranteBanda, [polo.id]: { nome: '', funcao: FUNCOES_BANDA[0] } });
                      }}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-1.5 rounded-lg text-sm font-bold transition inline-flex items-center justify-center gap-1.5 shrink-0"
                    >
                      <PlusCircle className="w-4 h-4" /> Adicionar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
  );
}
