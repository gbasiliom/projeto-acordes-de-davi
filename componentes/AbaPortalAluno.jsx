import React from 'react';
import { AlertTriangle, Award, BookOpen, Calendar, CheckSquare, Clock, DollarSign, MapPin, Square, User, Users } from 'lucide-react';
import { formatarBRL, formatarDataCalendario, paraDataLocal } from '../regras.mjs';

// Aba "portal" — extraída do App.jsx (etapa 2 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function AbaPortalAluno({ souAluno, LOCALIZACOES, avaliacoesCadastradas, dadosPix, diaDoAgendamento, erroPix, fazerLogout, gerandoPix, loginCompartilhado, materiaisCadastrados, meusAgendamentos, meusInstrumentos, pagarComPix, pixEmAndamento, presencasCadastradas, proximaDataAula, saudacaoPortal, setAbaAtiva, setDadosPix, setMensagemSucesso, setPixEmAndamento, usuario }) {
  return (
          souAluno ? (
            <div className="max-w-5xl mx-auto space-y-6">
              <div className="bg-white p-6 rounded-xl shadow-sm border-l-4 border-emerald-500 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">
                    Olá, {saudacaoPortal}!
                  </h2>
                  <p className="text-sm text-slate-500 mt-1">{usuario.email}</p>
                </div>
                <button
                  onClick={fazerLogout}
                  className="px-4 py-2 text-sm font-bold text-red-600 border border-red-200 rounded-lg hover:bg-red-50 transition w-full sm:w-auto"
                >
                  Sair da Conta
                </button>
              </div>

              {meusAgendamentos.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-xl border border-dashed border-slate-300 p-6">
                  <Calendar className="w-12 h-12 text-slate-300 mx-auto mb-2" />
                  <p className="text-slate-500 font-medium">Você ainda não tem nenhuma aula agendada.</p>
                  <button
                    onClick={() => setAbaAtiva('novo')}
                    className="mt-4 inline-flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 transition"
                  >
                    Agendar Aula
                  </button>
                </div>
              ) : (
                <>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-1 space-y-4">
                    {meusAgendamentos.map((item) => (
                      <div key={item.id} className="bg-emerald-800 text-white rounded-xl shadow-sm p-5">
                        {loginCompartilhado && (
                          <p className="text-sm font-bold text-white mb-1">{item.nome}</p>
                        )}
                        <div className="flex items-center text-emerald-200 mb-1 gap-2 text-xs font-semibold uppercase tracking-wide">
                          <MapPin className="w-4 h-4" /> {LOCALIZACOES.find(l => l.id === item.local)?.nome}
                        </div>
                        <h3 className="text-lg font-bold leading-tight capitalize">{item.instrumento} — {diaDoAgendamento(item) || 'Horário a combinar'}</h3>
                        <div className="mt-3 bg-emerald-900/40 rounded-lg p-3 flex items-center gap-2">
                          <Clock className="w-5 h-5 text-emerald-300" />
                          <span className="font-bold">{item.horarioLabel || item.horario || 'A combinar'}</span>
                        </div>
                        {proximaDataAula(item) && (
                          <p className="text-xs text-emerald-200 mt-2 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" />
                            Próxima aula: <span className="font-semibold text-white">{paraDataLocal(proximaDataAula(item)).toLocaleDateString('pt-BR')}</span>
                          </p>
                        )}
                        <p className="text-xs text-emerald-200 mt-3">
                          {item.pago ? 'Pagamento em dia.' : 'Pagamento pendente — fale com a coordenação.'}
                        </p>

                        {!item.pago && (
                          item.valorCombinado ? (
                            <button
                              onClick={() => pagarComPix(item)}
                              disabled={gerandoPix}
                              className="mt-3 w-full bg-white hover:bg-emerald-50 disabled:opacity-60 text-emerald-800 px-3 py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5"
                            >
                              <DollarSign className="w-3.5 h-3.5" />
                              {gerandoPix && pixEmAndamento !== item.id ? 'Gerando Pix...' : `Pagar ${formatarBRL(item.valorCombinado)} com Pix`}
                            </button>
                          ) : (
                            <p className="text-[11px] text-emerald-300 mt-3 italic">Aguardando a coordenação combinar o valor do pagamento.</p>
                          )
                        )}
                      </div>
                    ))}

                    {erroPix && (
                      <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>{erroPix}</span>
                      </div>
                    )}

                    {dadosPix && (
                      <div className="bg-white border-4 border-double border-emerald-700 rounded-2xl p-6 text-center shadow-xl">
                        <h3 className="text-base font-bold text-emerald-900 mb-1">Pagamento via Pix</h3>
                        <p className="text-xs text-slate-500 mb-4">Escaneie o QR Code ou copie o código no app do seu banco.</p>
                        {dadosPix.qrCodeBase64 && (
                          <img
                            src={`data:image/png;base64,${dadosPix.qrCodeBase64}`}
                            alt="QR Code Pix"
                            className="mx-auto mb-4 w-48 h-48 rounded-lg border border-slate-200"
                          />
                        )}
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(dadosPix.qrCode || '').then(() => {
                              setMensagemSucesso('Código Pix copiado!');
                              setTimeout(() => setMensagemSucesso(''), 3000);
                            }).catch(() => {
                              setMensagemSucesso('Não foi possível copiar automaticamente — copie o código manualmente.');
                              setTimeout(() => setMensagemSucesso(''), 4000);
                            });
                          }}
                          className="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-xs font-bold transition mb-2"
                        >
                          Copiar código Pix
                        </button>
                        <button
                          onClick={() => { setDadosPix(null); setPixEmAndamento(null); }}
                          className="w-full text-xs text-slate-500 hover:text-slate-700 transition"
                        >
                          Cancelar
                        </button>
                        <p className="text-[11px] text-slate-400 mt-4">
                          A confirmação é automática — assim que o pagamento cair, essa tela fecha sozinha e o status muda pra "Pagamento em dia".
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-2 bg-white rounded-xl shadow-sm p-6 border border-slate-200">
                    <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                      <BookOpen className="w-5 h-5 text-emerald-600" /> Material Didático (Prática em Casa)
                    </h3>
                    <div className="space-y-3">
                      {materiaisCadastrados
                        .filter((mat) => mat.instrumento === 'todos' || meusInstrumentos.has(mat.instrumento))
                        .map((mat) => (
                          <a
                            key={mat.id}
                            href={mat.link}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50 transition"
                          >
                            <div>
                              <p className="text-sm font-bold text-slate-800">{mat.titulo}</p>
                              <p className="text-xs text-slate-500 uppercase tracking-wide">{mat.tipo}</p>
                            </div>
                            <span className="text-xs font-semibold text-emerald-700 border border-emerald-200 bg-white px-3 py-1.5 rounded-lg">Abrir</span>
                          </a>
                        ))}
                    </div>
                    {materiaisCadastrados.filter((mat) => mat.instrumento === 'todos' || meusInstrumentos.has(mat.instrumento)).length === 0 && (
                      <p className="text-xs text-slate-400 mt-4">
                        Nenhum material disponível ainda — a coordenação ainda vai subir o conteúdo aqui.
                      </p>
                    )}
                  </div>

                  <div className="lg:col-span-3 bg-white rounded-xl shadow-sm p-6 border border-slate-200">
                    <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                      <CheckSquare className="w-5 h-5 text-emerald-600" /> Histórico de Frequência
                    </h3>
                    {(() => {
                      const meusIds = new Set(meusAgendamentos.map((item) => item.id));
                      const minhasPresencas = presencasCadastradas
                        .filter((p) => meusIds.has(p.agendamentoId))
                        .sort((a, b) => (a.data < b.data ? 1 : -1));
                      if (minhasPresencas.length === 0) {
                        return <p className="text-xs text-slate-400">Nenhuma chamada registrada ainda.</p>;
                      }
                      return (
                        <div className="space-y-2">
                          {minhasPresencas.map((p) => (
                            <div key={p.id} className="flex items-center justify-between p-2.5 rounded-lg border border-slate-100 bg-slate-50 text-sm">
                              <span className="text-slate-700 font-medium">{formatarDataCalendario(p.data)}</span>
                              <span className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 ${p.presente ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                                {p.presente ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                                {p.presente ? 'PRESENTE' : 'FALTOU'}
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="lg:col-span-3 bg-white rounded-xl shadow-sm p-6 border border-slate-200">
                    <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                      <Award className="w-5 h-5 text-emerald-600" /> Avaliações de Desempenho
                    </h3>
                    {(() => {
                      const meusIds = new Set(meusAgendamentos.map((item) => item.id));
                      const minhasAvaliacoes = avaliacoesCadastradas
                        .filter((a) => meusIds.has(a.agendamentoId))
                        .sort((a, b) => (a.data < b.data ? 1 : -1));
                      if (minhasAvaliacoes.length === 0) {
                        return <p className="text-xs text-slate-400">A coordenação ainda não deixou nenhuma avaliação por aqui.</p>;
                      }
                      return (
                        <div className="space-y-3">
                          {minhasAvaliacoes.map((a) => (
                            <div key={a.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                              <p className="text-xs font-semibold text-emerald-700 mb-1">{formatarDataCalendario(a.data)}</p>
                              <p className="text-sm text-slate-700 whitespace-pre-wrap">{a.texto}</p>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {(() => {
                  const integrantes = LOCALIZACOES.find(l => l.id === meusAgendamentos[0]?.local)?.integrantesBanda || [];
                  if (integrantes.length === 0) return null;
                  return (
                    <div className="bg-white rounded-xl shadow-sm p-6 border border-slate-200">
                      <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                        <Users className="w-5 h-5 text-emerald-600" /> Integrantes da Banda
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {integrantes.map((integrante) => (
                          <div key={integrante.id} className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50">
                            <span className="text-sm font-medium text-slate-700">{integrante.nome}</span>
                            <span className="text-xs font-semibold uppercase text-emerald-700">{integrante.funcao}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
                </>
              )}
            </div>
          ) : (
            <div className="text-center py-12 bg-white rounded-xl border border-dashed border-slate-300 p-6 max-w-md mx-auto">
              <User className="w-12 h-12 text-slate-300 mx-auto mb-2" />
              <p className="text-slate-500 font-medium">Faça login pra ver seu portal.</p>
              <button
                onClick={() => setAbaAtiva('loginAluno')}
                className="mt-4 inline-flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 transition"
              >
                Entrar
              </button>
            </div>
          )
  );
}
