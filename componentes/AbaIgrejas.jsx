import React from 'react';
import { AlertTriangle, BookOpen, DollarSign, KeyRound, Printer, Trash2 } from 'lucide-react';
import { VALOR_PACOTE_PADRAO_OUTROS, VALOR_PACOTE_POR_POLO, formatarBRL, numParcelasDoPolo } from '../regras.mjs';

// Aba "igrejas" — extraída do App.jsx (etapa 2 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function AbaIgrejas({ LOCALIZACOES, abrirReciboIgreja, acessoIgrejaAberto, adicionarIgreja, agendamentos, alterarDataPagamentoIgreja, alterarDataPagamentoParcelaIgreja, alterarFormaPagamentoIgreja, alterarValorCombinadoIgreja, alterarValorParcelaIgreja, alternarPagamentoIgreja, alternarPagamentoParcelaIgreja, cancelarEdicaoIgreja, criarOuRedefinirAcessoIgreja, dadosPixIgreja, editandoIgreja, erroAcessoIgreja, erroIgreja, erroPixIgreja, formAcessoIgreja, gerandoPixIgreja, gerarPixIgreja, igrejaComPixAberto, igrejasCadastradas, iniciarEdicaoIgreja, novaIgreja, removerIgreja, salvandoAcessoIgreja, salvandoIgreja, salvarEdicaoIgreja, setAcessoIgrejaAberto, setDadosPixIgreja, setEditandoIgreja, setErroAcessoIgreja, setFormAcessoIgreja, setIgrejaComPixAberto, setMensagemSucesso, setNovaIgreja }) {
  return (
          <div className="space-y-6 max-w-4xl mx-auto">
            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              <div className="mb-4 pb-4 border-b border-slate-100">
                <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                  <BookOpen className="w-6 h-6 text-emerald-600" /> Igrejas Mantenedoras
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Cadastre a igreja que mantém/paga o pacote de um polo, e gere UMA cobrança Pix única
                  pro polo inteiro — em vez de cobrar aluno por aluno. Isso não muda nada no que já
                  existia: os campos de pagamento de cada aluno na aba Pagamentos e o botão de Pix no
                  Portal do Aluno continuam funcionando do mesmo jeito.
                </p>
              </div>

              {erroIgreja && (
                <div className="mb-4 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{erroIgreja}</span>
                </div>
              )}

              <form onSubmit={adicionarIgreja} className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end bg-slate-50 p-4 rounded-lg border border-slate-200 mb-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Nome da Igreja</label>
                  <input
                    type="text"
                    value={novaIgreja.nome}
                    onChange={(e) => setNovaIgreja({ ...novaIgreja, nome: e.target.value })}
                    placeholder="Ex: Igreja Tabernáculo (Penha do Côco)"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Polo que ela mantém</label>
                  <select
                    value={novaIgreja.poloId}
                    onChange={(e) => setNovaIgreja({ ...novaIgreja, poloId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">Selecione o polo...</option>
                    {LOCALIZACOES.map((polo) => (
                      <option key={polo.id} value={polo.id}>{polo.nome}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Responsável (opcional)</label>
                  <input
                    type="text"
                    value={novaIgreja.responsavel}
                    onChange={(e) => setNovaIgreja({ ...novaIgreja, responsavel: e.target.value })}
                    placeholder="Ex: Pastor João"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Telefone (opcional)</label>
                  <input
                    type="text"
                    value={novaIgreja.telefone}
                    onChange={(e) => setNovaIgreja({ ...novaIgreja, telefone: e.target.value })}
                    placeholder="Ex: (98) 90000-0000"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={salvandoIgreja}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition shadow-sm disabled:opacity-60"
                  >
                    {salvandoIgreja ? 'Salvando...' : 'Adicionar Igreja'}
                  </button>
                </div>
              </form>

              {erroPixIgreja && (
                <div className="mb-4 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{erroPixIgreja}</span>
                </div>
              )}

              {dadosPixIgreja && (
                <div className="mb-4 bg-white border-4 border-double border-emerald-700 rounded-2xl p-6 text-center shadow-xl max-w-sm mx-auto">
                  <h3 className="text-base font-bold text-emerald-900 mb-1">Pagamento via Pix da Igreja</h3>
                  <p className="text-xs text-slate-500 mb-4">Escaneie o QR Code ou copie o código no app do banco do responsável pelo pagamento.</p>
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
                    A confirmação é automática — assim que o pagamento cair, essa tela fecha sozinha e o
                    status da igreja muda pra "Pago".
                  </p>
                </div>
              )}

              <div className="space-y-2">
                {igrejasCadastradas.map((igreja) => (
                  <div key={igreja.id} className="p-4 rounded-lg border border-slate-200 bg-slate-50">
                    {editandoIgreja?.id === igreja.id ? (
                      <form onSubmit={salvarEdicaoIgreja} className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-end">
                        <input
                          type="text"
                          value={editandoIgreja.nome}
                          onChange={(e) => setEditandoIgreja({ ...editandoIgreja, nome: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                        />
                        <select
                          value={editandoIgreja.poloId}
                          onChange={(e) => setEditandoIgreja({ ...editandoIgreja, poloId: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                        >
                          <option value="">Selecione o polo...</option>
                          {LOCALIZACOES.map((polo) => (
                            <option key={polo.id} value={polo.id}>{polo.nome}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={editandoIgreja.responsavel}
                          onChange={(e) => setEditandoIgreja({ ...editandoIgreja, responsavel: e.target.value })}
                          placeholder="Responsável"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                        />
                        <input
                          type="text"
                          value={editandoIgreja.telefone}
                          onChange={(e) => setEditandoIgreja({ ...editandoIgreja, telefone: e.target.value })}
                          placeholder="Telefone"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                        />
                        <div className="flex gap-2 sm:col-span-2">
                          <button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 rounded-lg text-xs font-semibold transition">Salvar</button>
                          <button type="button" onClick={cancelarEdicaoIgreja} className="bg-slate-200 hover:bg-slate-300 text-slate-700 px-3 py-2 rounded-lg text-xs font-semibold transition">Cancelar</button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-3 mb-3">
                          <div>
                            <p className="text-sm font-bold text-slate-800">{igreja.nome}</p>
                            <p className="text-xs text-slate-500">
                              Polo: {LOCALIZACOES.find(l => l.id === igreja.poloId)?.nome || 'Polo não encontrado'}
                              {igreja.responsavel ? ` · ${igreja.responsavel}` : ''}
                              {igreja.telefone ? ` · ${igreja.telefone}` : ''}
                            </p>
                            <p className="text-xs text-slate-400 mt-0.5">
                              {agendamentos.filter(a => a.local === igreja.poloId).length} aluno(s) nesse polo
                            </p>
                          </div>
                          <div className="flex gap-2 shrink-0">
                            <button
                              onClick={() => iniciarEdicaoIgreja(igreja)}
                              className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-medium transition"
                            >
                              Editar
                            </button>
                            <button
                              onClick={() => removerIgreja(igreja)}
                              className="bg-red-50 hover:bg-red-100 text-red-600 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Remover
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-slate-200">
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Forma</label>
                            <select
                              value={igreja.formaPagamento || 'pix'}
                              onChange={(e) => alterarFormaPagamentoIgreja(igreja.id, e.target.value)}
                              className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                            >
                              <option value="pix">Pix</option>
                              <option value="dinheiro">Dinheiro</option>
                              <option value="outro">Outro</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Data do pagamento</label>
                            <input
                              type="date"
                              value={igreja.dataPagamento || ''}
                              onChange={(e) => alterarDataPagamentoIgreja(igreja.id, e.target.value)}
                              className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                            />
                          </div>
                          <div className="col-span-2 sm:col-span-1">
                            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Valor combinado (R$)</label>
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={igreja.valorCombinado ?? ''}
                                onChange={(e) => alterarValorCombinadoIgreja(igreja.id, e.target.value)}
                                placeholder="0,00"
                                className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                              />
                              <button
                                type="button"
                                onClick={() => alterarValorCombinadoIgreja(igreja.id, String(VALOR_PACOTE_POR_POLO[igreja.poloId] ?? VALOR_PACOTE_PADRAO_OUTROS))}
                                className="shrink-0 text-[10px] font-semibold text-emerald-700 hover:text-emerald-900 underline whitespace-nowrap"
                              >
                                sugestão
                              </button>
                            </div>
                          </div>
                          <div className="flex flex-col items-start gap-1">
                            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Status</label>
                            {numParcelasDoPolo(igreja.poloId) > 1 ? (
                              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                                Ver parcelas ↓
                              </span>
                            ) : (
                              <button
                                onClick={() => alternarPagamentoIgreja(igreja.id, igreja.pago)}
                                className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition ${igreja.pago ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}
                              >
                                {igreja.pago ? 'PAGO ✓' : 'PENDENTE ✕'}
                              </button>
                            )}
                          </div>
                        </div>

                        {numParcelasDoPolo(igreja.poloId) > 1 && (
                          // Pacote dividido em parcelas (ex: Água Limpa, 2x) — cada parcela
                          // tem seu próprio valor/data/status (ver PARCELAS_POR_POLO).
                          <div className="mt-3 pt-3 border-t border-slate-200 grid gap-2 sm:grid-cols-2">
                            {Array.from({ length: numParcelasDoPolo(igreja.poloId) }, (_, i) => i + 1).map((n) => {
                              // Campo de valor começa vazio de propósito — só é preenchido no dia
                              // real do pagamento (com o valor combinado, ou clicando "usar sugestão").
                              const valorSugeridoParcela = (Number(igreja.valorCombinado) || 0) / numParcelasDoPolo(igreja.poloId);
                              const pagoParcela = !!igreja[`parcela${n}Pago`];
                              return (
                                <div key={n} className="bg-slate-50 border border-slate-200 rounded-lg p-2 space-y-1.5">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-bold text-slate-600">Parcela {n}/{numParcelasDoPolo(igreja.poloId)}</span>
                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${pagoParcela ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                                      {pagoParcela ? 'PAGO ✓' : 'PENDENTE ✕'}
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-2 gap-1.5">
                                    <div>
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={igreja[`parcela${n}Valor`] ?? ''}
                                        onChange={(e) => alterarValorParcelaIgreja(igreja.id, n, e.target.value)}
                                        placeholder={`Sugestão: ${formatarBRL(valorSugeridoParcela)}`}
                                        className="w-full px-2 py-1 border border-slate-300 rounded-lg text-[11px] bg-white focus:ring-2 focus:ring-emerald-500"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => alterarValorParcelaIgreja(igreja.id, n, String(valorSugeridoParcela))}
                                        className="mt-0.5 text-[9px] font-semibold text-emerald-700 hover:text-emerald-900 underline"
                                      >
                                        usar sugestão
                                      </button>
                                    </div>
                                    <input
                                      type="date"
                                      value={igreja[`parcela${n}DataPagamento`] || ''}
                                      onChange={(e) => alterarDataPagamentoParcelaIgreja(igreja.id, n, e.target.value)}
                                      className="w-full px-2 py-1 border border-slate-300 rounded-lg text-[11px] bg-white focus:ring-2 focus:ring-emerald-500"
                                    />
                                  </div>
                                  <button
                                    onClick={() => alternarPagamentoParcelaIgreja(igreja.id, n, pagoParcela)}
                                    className={`w-full px-2 py-1 rounded-lg text-[11px] font-bold transition ${pagoParcela ? 'bg-amber-600 hover:bg-amber-700 text-white' : 'bg-green-600 hover:bg-green-700 text-white'}`}
                                  >
                                    {pagoParcela ? 'Marcar Pendente' : 'Marcar como Pago'}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {!igreja.pago && (
                          igreja.valorCombinado ? (
                            <button
                              onClick={() => gerarPixIgreja(igreja)}
                              disabled={gerandoPixIgreja}
                              className="mt-3 w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-3 py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5"
                            >
                              <DollarSign className="w-3.5 h-3.5" />
                              {gerandoPixIgreja && igrejaComPixAberto !== igreja.id ? 'Gerando Pix...' : `Gerar Pix de ${formatarBRL(igreja.valorCombinado)} pra essa igreja`}
                            </button>
                          ) : (
                            <p className="text-[11px] text-slate-400 mt-3 italic">Defina o valor combinado acima pra poder gerar o Pix.</p>
                          )
                        )}
                        {numParcelasDoPolo(igreja.poloId) > 1 && (
                          <p className="text-[10px] text-slate-400 italic mt-1.5">
                            O Pix acima (se usado) é sempre pelo valor combinado total — o controle de cada parcela é só pra acompanhamento aqui no sistema.
                          </p>
                        )}

                        {igreja.dataPagamento && (
                          <button
                            onClick={() => abrirReciboIgreja(igreja)}
                            className="mt-2 w-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5"
                          >
                            <Printer className="w-3.5 h-3.5" /> Gerar Recibo (em nome da igreja)
                          </button>
                        )}

                        <div className="mt-3 pt-3 border-t border-slate-200">
                          {igreja.email ? (
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <p className="text-[11px] text-slate-500">
                                <KeyRound className="w-3.5 h-3.5 inline -mt-0.5 mr-1 text-emerald-600" />
                                Acesso liberado: <span className="font-semibold text-slate-700">{igreja.email}</span>
                              </p>
                              <button
                                type="button"
                                onClick={() => {
                                  setAcessoIgrejaAberto(igreja.id);
                                  setFormAcessoIgreja({ email: igreja.email, senha: '' });
                                  setErroAcessoIgreja('');
                                }}
                                className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 underline whitespace-nowrap"
                              >
                                Redefinir senha / polo
                              </button>
                            </div>
                          ) : (
                            acessoIgrejaAberto !== igreja.id && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAcessoIgrejaAberto(igreja.id);
                                  setFormAcessoIgreja({ email: '', senha: '' });
                                  setErroAcessoIgreja('');
                                }}
                                className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5"
                              >
                                <KeyRound className="w-3.5 h-3.5" /> Criar acesso da igreja (Portal da Igreja)
                              </button>
                            )
                          )}

                          {acessoIgrejaAberto === igreja.id && (
                            <form
                              onSubmit={(e) => criarOuRedefinirAcessoIgreja(igreja, e)}
                              className="mt-2 space-y-2 bg-slate-50 p-3 rounded-lg border border-slate-200"
                            >
                              {erroAcessoIgreja && (
                                <div className="bg-red-50 border border-red-200 text-red-700 p-2 rounded-lg text-[11px] flex items-center gap-1.5">
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                  <span>{erroAcessoIgreja}</span>
                                </div>
                              )}
                              <input
                                type="email"
                                required
                                placeholder="E-mail de acesso da igreja"
                                value={formAcessoIgreja.email}
                                onChange={(e) => setFormAcessoIgreja({ ...formAcessoIgreja, email: e.target.value })}
                                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500"
                              />
                              <input
                                type="text"
                                required
                                placeholder="Senha (mínimo 6 caracteres)"
                                value={formAcessoIgreja.senha}
                                onChange={(e) => setFormAcessoIgreja({ ...formAcessoIgreja, senha: e.target.value })}
                                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500"
                              />
                              <p className="text-[10px] text-slate-400">
                                Anote essa senha antes de salvar — depois de salva, só dá pra ver de novo redefinindo.
                              </p>
                              <div className="flex gap-2">
                                <button
                                  type="submit"
                                  disabled={salvandoAcessoIgreja}
                                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition"
                                >
                                  {salvandoAcessoIgreja ? 'Salvando...' : 'Salvar acesso'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => { setAcessoIgrejaAberto(null); setErroAcessoIgreja(''); }}
                                  className="bg-slate-200 hover:bg-slate-300 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-semibold transition"
                                >
                                  Cancelar
                                </button>
                              </div>
                            </form>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                ))}
                {igrejasCadastradas.length === 0 && (
                  <div className="text-center py-8 bg-slate-50 rounded-lg border border-dashed border-slate-300">
                    <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                    <p className="text-slate-500 font-medium text-sm">Nenhuma igreja cadastrada ainda.</p>
                    <p className="text-xs text-slate-400 mt-1">Cadastre a igreja mantenedora de um polo no formulário acima pra gerar a cobrança consolidada.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
  );
}
