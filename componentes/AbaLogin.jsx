import React from 'react';
import { AlertTriangle, CheckCircle, Guitar, KeyRound, LogIn, Mail, Music, ShieldCheck } from 'lucide-react';

// Aba "login" — extraída do App.jsx (etapa 2 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function AbaLogin({ emailAdmin, enviarResetSenha, erroLogin, fazerLogin, mensagemResetSenha, senhaAdmin, setAbaAtiva, setEmailAdmin, setErroLogin, setSenhaAdmin }) {
  return (
          <div className="min-h-[65vh] flex items-center justify-center py-10 px-2">
            <div className="w-full max-w-sm">
              <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
                <div className="relative overflow-hidden bg-gradient-to-br from-emerald-700 via-emerald-600 to-emerald-800 px-6 py-8 text-center">
                  <Guitar className="w-36 h-36 absolute -right-6 -top-6 rotate-12 text-white opacity-10 pointer-events-none" />
                  <Music className="w-20 h-20 absolute -left-6 bottom-0 -rotate-12 text-white opacity-10 pointer-events-none" />
                  <img
                    src="/logo-acordes-de-davi.svg"
                    alt="Logo Acordes de Davi"
                    className="w-16 h-16 mx-auto mb-3 relative z-10 drop-shadow"
                  />
                  <h2 className="text-white font-serif font-bold text-xl tracking-wide relative z-10">Painel Administrativo</h2>
                  <p className="text-emerald-100 text-xs mt-1 relative z-10">Projeto Acordes de Davi</p>
                </div>

                <div className="p-6">
                  <div className="flex items-center gap-2 text-slate-500 text-xs mb-5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Acesso restrito — use seu e-mail e senha do Firebase.</span>
                  </div>

                  {erroLogin && (
                    <div className="mb-4 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{erroLogin}</span>
                    </div>
                  )}
                  {mensagemResetSenha && (
                    <div className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-700 p-3 rounded-lg text-xs flex items-center gap-2">
                      <CheckCircle className="w-4 h-4 shrink-0" />
                      <span>{mensagemResetSenha}</span>
                    </div>
                  )}

                  <form onSubmit={fazerLogin} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">E-mail</label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="email"
                          required
                          value={emailAdmin}
                          onChange={(e) => setEmailAdmin(e.target.value)}
                          placeholder="ex: auladeinstrumentos@..."
                          className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Senha</label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="password"
                          required
                          value={senhaAdmin}
                          onChange={(e) => setSenhaAdmin(e.target.value)}
                          placeholder="••••••••"
                          className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => enviarResetSenha(emailAdmin, setErroLogin)}
                        className="mt-1.5 text-xs text-emerald-700 hover:text-emerald-800 font-medium underline underline-offset-2"
                      >
                        Esqueci minha senha
                      </button>
                    </div>

                    <div className="pt-2 flex flex-col gap-2">
                      <button
                        type="submit"
                        className="w-full bg-gradient-to-r from-emerald-600 to-emerald-700 text-white font-semibold py-2.5 rounded-lg text-sm hover:from-emerald-700 hover:to-emerald-800 transition shadow-md flex items-center justify-center gap-2"
                      >
                        <LogIn className="w-4 h-4" /> Entrar no Painel
                      </button>
                      <button
                        type="button"
                        onClick={() => setAbaAtiva('painel')}
                        className="w-full px-3 py-2 border border-slate-300 text-slate-600 font-medium rounded-lg text-sm hover:bg-slate-50 transition text-center"
                      >
                        Voltar
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          </div>
  );
}
