import React from 'react';
import { AlertTriangle, Trash2, Upload } from 'lucide-react';
import { nomeInstrumento } from '../constantes.mjs';

// Aba "materiais" — extraída do App.jsx (etapa 2 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function AbaMateriais({ INSTRUMENTOS, adicionarMaterial, erroMaterial, materiaisCadastrados, novoMaterial, removerMaterial, salvandoMaterial, setNovoMaterial }) {
  return (
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 max-w-3xl mx-auto">
            <h2 className="text-xl font-bold text-slate-800 mb-1 flex items-center gap-2">
              <Upload className="w-6 h-6 text-emerald-600" /> Materiais e Vídeos de Estudo
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Cole aqui o link de um material (TeraBox, Google Drive, YouTube, ou qualquer link que abra direto) —
              ele aparece pro aluno no Portal, filtrado pelo instrumento dele.
            </p>

            {erroMaterial && (
              <div className="mb-4 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{erroMaterial}</span>
              </div>
            )}

            <form onSubmit={adicionarMaterial} className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-lg border border-slate-200 mb-6">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Título</label>
                <input
                  type="text"
                  value={novoMaterial.titulo}
                  onChange={(e) => setNovoMaterial({ ...novoMaterial, titulo: e.target.value })}
                  placeholder="Ex: Acordes Básicos C, D, G"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Tipo</label>
                <select
                  value={novoMaterial.tipo}
                  onChange={(e) => setNovoMaterial({ ...novoMaterial, tipo: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="PDF">PDF</option>
                  <option value="Vídeo">Vídeo</option>
                  <option value="Link">Link</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Instrumento</label>
                <select
                  value={novoMaterial.instrumento}
                  onChange={(e) => setNovoMaterial({ ...novoMaterial, instrumento: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="todos">Todos os instrumentos</option>
                  {INSTRUMENTOS.map((inst) => (
                    <option key={inst.id} value={inst.id}>Só {nomeInstrumento(inst.id, INSTRUMENTOS)}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Link</label>
                <input
                  type="text"
                  value={novoMaterial.link}
                  onChange={(e) => setNovoMaterial({ ...novoMaterial, link: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={salvandoMaterial}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition shadow-sm disabled:opacity-60"
                >
                  {salvandoMaterial ? 'Salvando...' : 'Adicionar Material'}
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {materiaisCadastrados.map((mat) => (
                <div key={mat.id} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-800 truncate">{mat.titulo}</p>
                    <p className="text-xs text-slate-500">
                      {mat.tipo} · {mat.instrumento === 'todos' ? 'Todos os instrumentos' : nomeInstrumento(mat.instrumento, INSTRUMENTOS)}
                    </p>
                    <a href={mat.link} target="_blank" rel="noreferrer" className="text-xs text-emerald-600 hover:underline break-all">{mat.link}</a>
                  </div>
                  <button
                    onClick={() => removerMaterial(mat.id)}
                    className="bg-red-50 hover:bg-red-100 text-red-600 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remover
                  </button>
                </div>
              ))}
              {materiaisCadastrados.length === 0 && (
                <div className="text-center py-8 bg-slate-50 rounded-lg border border-dashed border-slate-300">
                  <Upload className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="text-slate-500 font-medium text-sm">Nenhum material cadastrado ainda.</p>
                </div>
              )}
            </div>
          </div>
  );
}
