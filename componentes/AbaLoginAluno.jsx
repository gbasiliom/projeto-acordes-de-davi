import React from 'react';
import { AlertTriangle, CheckCircle, LogIn } from 'lucide-react';

// Aba "loginAluno" — extraída do App.jsx (etapa 2 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function AbaLoginAluno({ emailAluno, enviarResetSenha, erroLoginAluno, fazerLoginAluno, mensagemResetSenha, senhaAluno, setAbaAtiva, setEmailAluno, setErroLoginAluno, setSenhaAluno }) {
  return (
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 max-w-sm mx-auto">
            <h2 className="text-lg font-bold text-slate-800 mb-2 flex items-center gap-2">
              <LogIn className="w-5 h-5 text-emerald-600" /> Portal do Aluno
            </h2>
            <p className="text-xs text-slate-500 mb-4">Entre com o e-mail e senha que você criou no cadastro.</p>

            {erroLoginAluno && (
              <div className="mb-4 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{erroLoginAluno}</span>
              </div>
            )}
            {mensagemResetSenha && (
              <div className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-700 p-3 rounded-lg text-xs flex items-center gap-2">
                <CheckCircle className="w-4 h-4 shrink-0" />
                <span>{mensagemResetSenha}</span>
              </div>
            )}

            <form onSubmit={fazerLoginAluno} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">E-mail</label>
                <input
                  type="email"
                  required
                  value={emailAluno}
                  onChange={(e) => setEmailAluno(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Senha</label>
                <input
                  type="password"
                  required
                  value={senhaAluno}
                  onChange={(e) => setSenhaAluno(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => enviarResetSenha(emailAluno, setErroLoginAluno)}
                  className="mt-1.5 text-xs text-emerald-700 hover:text-emerald-800 font-medium underline underline-offset-2"
                >
                  Esqueci minha senha
                </button>
              </div>
              <div className="pt-2 flex flex-col gap-2">
                <button
                  type="submit"
                  className="w-full bg-emerald-600 text-white font-medium py-2 rounded-lg text-sm hover:bg-emerald-700 transition shadow-sm"
                >
                  Acessar Meu Portal
                </button>
                <button
                  type="button"
                  onClick={() => setAbaAtiva('novo')}
                  className="w-full px-3 py-2 border border-slate-300 text-slate-600 font-medium rounded-lg text-sm hover:bg-slate-50 transition text-center"
                >
                  Ainda não tenho cadastro
                </button>
              </div>
            </form>
          </div>
  );
}
