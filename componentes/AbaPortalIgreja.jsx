import React from 'react';
import { AlertTriangle, BookOpen, Calendar, CheckSquare, DollarSign, Printer, Square, Users } from 'lucide-react';
import { formatarBRL, formatarDataCalendario, paraDataLocal } from '../regras.mjs';

// Aba "portalIgreja" — extraída do App.jsx (etapa 2 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function AbaPortalIgreja({ souIgreja, LOCALIZACOES, abrirReciboIgreja, avaliacoesCadastradas, dadosPixIgreja, erroPixIgreja, fazerLogout, gerandoPixIgreja, gerarPixIgreja, igrejaAlunoExpandido, meusAlunosIgreja, minhaIgreja, presencasCadastradas, proximaDataAula, proximoVencimentoIgreja, setAbaAtiva, setDadosPixIgreja, setIgrejaAlunoExpandido, setIgrejaComPixAberto, setMensagemSucesso }) {
  return (
          souIgreja ? (
            minhaIgreja ? (
              <div className="max-w-5xl mx-auto space-y-6">
                <div className="bg-white p-6 rounded-xl shadow-sm border-l-4 border-emerald-500 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-slate-800">Olá, {minhaIgreja.nome}!</h2>
                    <p className="text-sm text-slate-500 mt-1">
                      Polo: {LOCALIZACOES.find(l => l.id === minhaIgreja.poloId)?.nome || 'Polo não encontrado'}
                      {minhaIgreja.responsavel ? ` · ${minhaIgreja.responsavel}` : ''}
                    </p>
                  </div>
                  <button
                    onClick={fazerLogout}
                    className="px-4 py-2 text-sm font-bold text-red-600 border border-red-200 rounded-lg hover:bg-red-50 transition w-full sm:w-auto"
                  >
                    Sair da Conta
                  </button>
                </div>

                <div className="bg-white rounded-xl shadow-sm p-6 border border-slate-200">
                  <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                    <DollarSign className="w-5 h-5 text-emerald-600" /> Pagamento do Pacote
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                    <div>
                      <p className="text-[10px] font-semibold text-slate-500 uppercase">Valor combinado</p>
                      <p className="text-sm font-bold text-slate-800">{minhaIgreja.valorCombinado ? formatarBRL(minhaIgreja.valorCombinado) : 'A combinar'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold text-slate-500 uppercase">Forma</p>
                      <p className="text-sm font-bold text-slate-800 capitalize">{minhaIgreja.formaPagamento || 'Pix'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold text-slate-500 uppercase">Data do pagamento</p>
                      <p className="text-sm font-bold text-slate-800">{minhaIgreja.dataPagamento ? new Date(minhaIgreja.dataPagamento + 'T00:00:00').toLocaleDateString('pt-BR') : '-'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold text-slate-500 uppercase">Status</p>
                      <span className={`inline-block mt-0.5 px-2.5 py-1 rounded-full text-[10px] font-bold ${minhaIgreja.pago ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                        {minhaIgreja.pago ? 'PAGO ✓' : 'PENDENTE ✕'}
                      </span>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold text-slate-500 uppercase">
                        {minhaIgreja.pago ? 'Próximo vencimento' : 'Vencimento'}
                      </p>
                      <p className="text-sm font-bold text-slate-800">
                        {proximoVencimentoIgreja(minhaIgreja)
                          ? paraDataLocal(proximoVencimentoIgreja(minhaIgreja)).toLocaleDateString('pt-BR')
                          : 'A combinar'}
                      </p>
                    </div>
                  </div>

                  {!minhaIgreja.pago && (
                    minhaIgreja.valorCombinado ? (
                      <button
                        onClick={() => gerarPixIgreja(minhaIgreja)}
                        disabled={gerandoPixIgreja}
                        className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-3 py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5"
                      >
                        <DollarSign className="w-3.5 h-3.5" />
                        {gerandoPixIgreja ? 'Gerando Pix...' : `Pagar ${formatarBRL(minhaIgreja.valorCombinado)} com Pix`}
                      </button>
                    ) : (
                      <p className="text-xs text-slate-400 italic">Aguardando a coordenação combinar o valor do pacote.</p>
                    )
                  )}

                  {erroPixIgreja && (
                    <div className="mt-3 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{erroPixIgreja}</span>
                    </div>
                  )}

                  {dadosPixIgreja && (
                    <div className="mt-4 bg-white border-4 border-double border-emerald-700 rounded-2xl p-6 text-center shadow-xl max-w-sm mx-auto">
                      <h3 className="text-base font-bold text-emerald-900 mb-1">Pagamento via Pix</h3>
                      <p className="text-xs text-slate-500 mb-4">Escaneie o QR Code ou copie o código no app do banco.</p>
                      {dadosPixIgreja.qrCodeBase64 && (
                        <img
                          src={`data:image/png;base64,${dadosPixIgreja.qrCodeBase64}`}
                          alt="QR Code Pix"
                          className="mx-auto mb-4 w-48 h-48 rounded-lg border border-slate-200"
                        />
                      )}
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(dadosPixIgreja.qrCode || '').then(() => {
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
                        onClick={() => { setDadosPixIgreja(null); setIgrejaComPixAberto(null); }}
                        className="w-full text-xs text-slate-500 hover:text-slate-700 transition"
                      >
                        Cancelar
                      </button>
                      <p className="text-[11px] text-slate-400 mt-4">
                        A confirmação é automática — assim que o pagamento cair, essa tela atualiza sozinha.
                      </p>
                    </div>
                  )}

                  {minhaIgreja.dataPagamento && (
                    <button
                      onClick={() => abrirReciboIgreja(minhaIgreja)}
                      className="mt-3 w-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5"
                    >
                      <Printer className="w-3.5 h-3.5" /> Gerar Recibo (em nome da igreja)
                    </button>
                  )}
                </div>

                {(() => {
                  const integrantes = LOCALIZACOES.find(l => l.id === minhaIgreja.poloId)?.integrantesBanda || [];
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

                <div className="bg-white rounded-xl shadow-sm p-6 border border-slate-200">
                  <h3 className="text-lg font-bold text-slate-800 mb-1 flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Users className="w-5 h-5 text-emerald-600" /> Alunos do seu polo
                  </h3>
                  <p className="text-xs text-slate-500 mb-4">
                    {meusAlunosIgreja.length} aluno(s) — clique num aluno pra ver o histórico de frequência e as avaliações de desempenho.
                  </p>
                  {meusAlunosIgreja.length === 0 ? (
                    <p className="text-sm text-slate-400 text-center py-6">Nenhum aluno registrado nesse polo ainda.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase bg-slate-50">
                            <th className="p-3">Aluno</th>
                            <th className="p-3">Instrumento</th>
                            <th className="p-3 text-center">Próxima aula</th>
                            <th className="p-3 text-center">Última aula</th>
                            <th className="p-3 text-center">Detalhes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm">
                          {meusAlunosIgreja.map((item) => {
                            const presencasDoAluno = presencasCadastradas
                              .filter((p) => p.agendamentoId === item.id)
                              .sort((a, b) => (a.data < b.data ? 1 : -1));
                            const avaliacoesDoAluno = avaliacoesCadastradas
                              .filter((a) => a.agendamentoId === item.id)
                              .sort((a, b) => (a.data < b.data ? 1 : -1));
                            const ultimaPresenca = presencasDoAluno[0];
                            const expandido = igrejaAlunoExpandido === item.id;
                            return (
                              <React.Fragment key={item.id}>
                                <tr
                                  onClick={() => setIgrejaAlunoExpandido(expandido ? null : item.id)}
                                  className="hover:bg-slate-50 transition cursor-pointer"
                                >
                                  <td className="p-3 font-bold text-slate-800">{item.nome}</td>
                                  <td className="p-3 text-xs text-slate-600 capitalize">{item.instrumento}</td>
                                  <td className="p-3 text-center">
                                    {proximaDataAula(item) ? (
                                      <span className="px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-700">
                                        <Calendar className="w-3.5 h-3.5" />
                                        {paraDataLocal(proximaDataAula(item)).toLocaleDateString('pt-BR')}
                                      </span>
                                    ) : (
                                      <span className="px-3 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-500">A combinar</span>
                                    )}
                                  </td>
                                  <td className="p-3 text-center">
                                    {ultimaPresenca ? (
                                      <span className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 ${ultimaPresenca.presente ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                                        {ultimaPresenca.presente ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                                        {formatarDataCalendario(ultimaPresenca.data)}
                                      </span>
                                    ) : (
                                      <span className="px-3 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-500">Sem chamada ainda</span>
                                    )}
                                  </td>
                                  <td className="p-3 text-center text-xs text-emerald-600 font-semibold whitespace-nowrap">
                                    {expandido ? 'Ocultar ▲' : 'Ver detalhes ▾'}
                                  </td>
                                </tr>
                                {expandido && (
                                  <tr>
                                    <td colSpan={5} className="p-4 bg-slate-50">
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                          <p className="text-xs font-bold text-slate-600 uppercase mb-2">Histórico de Frequência</p>
                                          {presencasDoAluno.length === 0 ? (
                                            <p className="text-xs text-slate-400">Nenhuma chamada registrada ainda.</p>
                                          ) : (
                                            <div className="space-y-1.5 max-h-48 overflow-y-auto">
                                              {presencasDoAluno.map((p) => (
                                                <div key={p.id} className="flex items-center justify-between text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                                                  <span className="text-slate-600">{formatarDataCalendario(p.data)}</span>
                                                  <span className={`font-bold ${p.presente ? 'text-emerald-700' : 'text-slate-400'}`}>
                                                    {p.presente ? 'PRESENTE' : 'FALTOU'}
                                                  </span>
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                        <div>
                                          <p className="text-xs font-bold text-slate-600 uppercase mb-2">Avaliações de Desempenho</p>
                                          {avaliacoesDoAluno.length === 0 ? (
                                            <p className="text-xs text-slate-400">Nenhuma avaliação registrada ainda.</p>
                                          ) : (
                                            <div className="space-y-1.5 max-h-48 overflow-y-auto">
                                              {avaliacoesDoAluno.map((a) => (
                                                <div key={a.id} className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                                                  <p className="text-[11px] font-bold text-emerald-700">{formatarDataCalendario(a.data)}</p>
                                                  <p className="text-xs text-slate-600 whitespace-pre-wrap">{a.texto}</p>
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-center py-12 bg-white rounded-xl border border-dashed border-slate-300 p-6 max-w-md mx-auto">
                <AlertTriangle className="w-12 h-12 text-amber-400 mx-auto mb-2" />
                <p className="text-slate-500 font-medium">Não encontrei o cadastro da sua igreja. Fale com a coordenação.</p>
              </div>
            )
          ) : (
            <div className="text-center py-12 bg-white rounded-xl border border-dashed border-slate-300 p-6 max-w-md mx-auto">
              <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-2" />
              <p className="text-slate-500 font-medium">Faça login pra ver o portal da sua igreja.</p>
              <button
                onClick={() => setAbaAtiva('loginIgreja')}
                className="mt-4 inline-flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 transition"
              >
                Entrar
              </button>
            </div>
          )
  );
}
