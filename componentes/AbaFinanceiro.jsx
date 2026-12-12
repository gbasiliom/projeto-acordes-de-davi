import React from 'react';
import { DollarSign, TrendingUp } from 'lucide-react';
import { dataBrIso, formatarBRL } from '../regras.mjs';

// Aba "financeiro" — extraída do App.jsx (etapa 2 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function AbaFinanceiro({ LOCALIZACOES, abrirRecibo, abrirReciboIgreja, adicionarDespesa, adicionarOuAtualizarMeta, alternarCobrancaPaga, cobrancasPorChamada, despesasCadastradas, gerandoPixCobranca, gerarPixCobranca, metasCadastradas, novaDespesa, novaMeta, pixCobranca, relatorioFinanceiro, removerDespesa, removerMeta, salvandoDespesa, salvandoMeta, setNovaDespesa, setNovaMeta, setPixCobranca }) {
  return (
          <div className="space-y-6 max-w-4xl mx-auto">
            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2 mb-1">
                <TrendingUp className="w-6 h-6 text-emerald-600" /> Relatório Financeiro
              </h2>
              <p className="text-xs text-slate-500">
                Mata Fria, São Luís, Tabernáculo e Água Limpa agora têm a seção "Cobranças por chamada" abaixo. Os outros
                polos (Chalé) seguem com vencimento calculado sozinho: a cada 14 dias (quinzena) — sem precisar digitar nenhuma data.
                Antes do vencimento chegar é "Pendente" (pagamento previsto); depois que chega/passa sem ter sido marcado
                como pago, vira "Atrasado". Quem já está marcado como pago aparece em "Em dia" já mostrando a PRÓXIMA data
                de pagamento (o ciclo seguinte), do mesmo jeito pra todos os polos.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
                <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-center">
                  <p className="text-[10px] font-bold text-green-700 uppercase">Em dia</p>
                  <p className="text-lg font-bold text-green-800">{relatorioFinanceiro.pago.itens.length}</p>
                  <p className="text-[10px] text-green-700">R$ {relatorioFinanceiro.pago.total.toFixed(2)}</p>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-center">
                  <p className="text-[10px] font-bold text-amber-700 uppercase">Pendente</p>
                  <p className="text-lg font-bold text-amber-800">{relatorioFinanceiro.pendente.itens.length}</p>
                  <p className="text-[10px] text-amber-700">R$ {relatorioFinanceiro.pendente.total.toFixed(2)}</p>
                </div>
                <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-center">
                  <p className="text-[10px] font-bold text-red-700 uppercase">Atrasado</p>
                  <p className="text-lg font-bold text-red-800">{relatorioFinanceiro.atrasado.itens.length}</p>
                  <p className="text-[10px] text-red-700">R$ {relatorioFinanceiro.atrasado.total.toFixed(2)}</p>
                </div>
                <div className="bg-slate-100 border border-slate-200 rounded-xl p-3 text-center">
                  <p className="text-[10px] font-bold text-slate-500 uppercase">Sem dados</p>
                  <p className="text-lg font-bold text-slate-600">{relatorioFinanceiro.semDados.itens.length}</p>
                  <p className="text-[10px] text-slate-500">falta config.</p>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-4">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wide text-emerald-800">Cobranças por chamada</h3>
                <p className="text-xs text-slate-500">
                  Geradas sozinhas pelas presenças marcadas na chamada. Mata Fria: R$ 30/aula, cobra ao marcar a 5ª aula.
                  São Luís: R$ 50/aula, por quinzena. Tabernáculo: R$ 600/mês, cobra na 4ª aula do mês. Água Limpa: R$ 200/aula, por quinzena.
                </p>
              </div>
              {(() => {
                const aPagar = cobrancasPorChamada.filter(c => !c.pago);
                const pagas = cobrancasPorChamada.filter(c => c.pago);
                const soma = (lista) => lista.reduce((total, c) => total + c.valor, 0);
                const linhaCobranca = (c) => (
                  <div key={c.id} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-800 truncate">{c.nome}</p>
                      <p className="text-xs text-slate-500">
                        {c.tipo === 'individual' ? 'Individual' : 'Pacote'} · {c.local} · {c.periodo}
                      </p>
                      {c.pago && c.proximo && (
                        <p className="text-xs font-semibold text-green-700 mt-0.5">Próximo pagamento: {c.proximo}</p>
                      )}
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <p className="text-sm font-bold text-slate-800">R$ {c.valor.toFixed(2)}</p>
                      <p className="text-[10px] text-slate-400">Gerada em {dataBrIso(c.vencimento)}</p>
                      {!c.pago && (
                        <button
                          onClick={() => gerarPixCobranca(c)}
                          disabled={gerandoPixCobranca !== null}
                          className="block w-full text-[11px] font-bold px-2.5 py-1 rounded-lg transition text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-50"
                        >
                          {gerandoPixCobranca === c.id ? 'Gerando...' : 'Gerar Pix (QR)'}
                        </button>
                      )}
                      <button
                        onClick={() => alternarCobrancaPaga(c)}
                        className={`block w-full text-[11px] font-bold px-2.5 py-1 rounded-lg transition ${c.pago ? 'text-slate-600 bg-white border border-slate-300 hover:bg-slate-100' : 'text-white bg-emerald-600 hover:bg-emerald-700'}`}
                      >
                        {c.pago ? 'Desfazer pagamento' : 'Marcar como pago'}
                      </button>
                    </div>
                    {pixCobranca?.id === c.id && (
                      <div className="w-full basis-full mt-2 p-3 rounded-lg bg-white border border-emerald-200 space-y-2">
                        <p className="text-xs font-bold text-emerald-800">Pix de {formatarBRL(pixCobranca.valor)} · a baixa é automática quando pago</p>
                        <div className="flex flex-col sm:flex-row gap-3 items-center">
                          {pixCobranca.qrCodeBase64 && (
                            <img src={`data:image/png;base64,${pixCobranca.qrCodeBase64}`} alt="QR Code Pix" className="w-40 h-40" />
                          )}
                          <div className="flex-1 min-w-0 space-y-2 w-full">
                            <textarea readOnly value={pixCobranca.qrCode} rows={3} className="w-full px-2 py-1 border border-slate-300 rounded text-[10px] font-mono" />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => navigator.clipboard.writeText(pixCobranca.qrCode || '')}
                                className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                              >
                                Copiar código
                              </button>
                              <button
                                type="button"
                                onClick={() => setPixCobranca(null)}
                                className="text-[11px] font-semibold px-2.5 py-1 rounded-lg text-slate-600 hover:bg-slate-100"
                              >
                                Fechar
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
                return (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-center">
                        <p className="text-[10px] font-bold text-amber-700 uppercase">A pagar</p>
                        <p className="text-lg font-bold text-amber-800">{aPagar.length}</p>
                        <p className="text-[10px] text-amber-700">R$ {soma(aPagar).toFixed(2)}</p>
                      </div>
                      <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-center">
                        <p className="text-[10px] font-bold text-green-700 uppercase">Pagas</p>
                        <p className="text-lg font-bold text-green-800">{pagas.length}</p>
                        <p className="text-[10px] text-green-700">R$ {soma(pagas).toFixed(2)}</p>
                      </div>
                    </div>
                    {aPagar.length === 0 ? (
                      <p className="text-xs text-slate-400">Nenhuma cobrança a pagar no momento.</p>
                    ) : (
                      <div className="space-y-2">{aPagar.map(linhaCobranca)}</div>
                    )}
                    {pagas.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wide text-green-700">Pagas · próximo pagamento ({pagas.length})</p>
                        {pagas.map(linhaCobranca)}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            {[
              { chave: 'atrasado', titulo: 'Atrasados', cor: 'text-red-700', vazio: 'Nenhuma conta atrasada. 🎉' },
              { chave: 'pendente', titulo: 'Pendentes (pagamento previsto)', cor: 'text-amber-700', vazio: 'Nenhuma conta pendente no momento.' },
              { chave: 'pago', titulo: 'Em dia', cor: 'text-green-700', vazio: 'Nenhuma conta paga ainda.' },
              { chave: 'semDados', titulo: 'Sem dados suficientes pra calcular', cor: 'text-slate-500', vazio: 'Tudo certo — nenhuma conta travada por falta de configuração.' }
            ].map((secao) => (
              <div key={secao.chave} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <h3 className={`text-sm font-bold uppercase tracking-wide mb-3 ${secao.cor}`}>{secao.titulo}</h3>
                {relatorioFinanceiro[secao.chave].itens.length === 0 ? (
                  <p className="text-xs text-slate-400">{secao.vazio}</p>
                ) : (
                  <div className="space-y-2">
                    {relatorioFinanceiro[secao.chave].itens.map((linha, i) => (
                      <div key={`${linha.tipo}-${linha.nome}-${i}`} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-800 truncate">{linha.nome}</p>
                          <p className="text-xs text-slate-500">
                            {linha.tipo === 'individual' ? 'Individual' : 'Pacote/Igreja'} · {linha.local}
                            {linha.numeroRecibo && (
                              <span className="ml-2 text-emerald-700 font-semibold">· Recibo Nº {String(linha.numeroRecibo).padStart(6, '0')}</span>
                            )}
                          </p>
                          {secao.chave === 'semDados' && linha.motivo && (
                            <p className="text-[10px] text-slate-400 mt-0.5">{linha.motivo}</p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold text-slate-800">R$ {linha.valor.toFixed(2)}</p>
                          {linha.vencimento && (
                            <p className="text-[10px] text-slate-400">
                              {secao.chave === 'pago' ? 'Próximo vencimento' : 'Vencimento'}: {new Date(`${linha.vencimento}T00:00:00`).toLocaleDateString('pt-BR')}
                            </p>
                          )}
                          {/* Só faz sentido gerar/ver o recibo de quem já está pago — pendente/atrasado
                              ainda não teve pagamento pra emitir recibo de nada. */}
                          {secao.chave === 'pago' && linha.itemOriginal && (
                            <button
                              onClick={() => linha.origem === 'igreja' ? abrirReciboIgreja(linha.itemOriginal) : abrirRecibo(linha.itemOriginal)}
                              className="mt-1 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 underline"
                            >
                              {linha.numeroRecibo ? 'Ver recibo' : 'Gerar recibo'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {/* Despesas e metas — parte da "estrutura completa para financeiro" pedida:
                registro de gastos (pra abater da receita) e meta de faturamento por
                polo/mês (pra comparar quanto já faturou contra quanto queria faturar). As
                duas alimentam o relatório financeiro completo da aba "Relatórios". */}
            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              <h3 className="text-sm font-bold uppercase tracking-wide text-slate-700 mb-3 flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-emerald-600" /> Despesas
              </h3>
              <form onSubmit={adicionarDespesa} className="grid grid-cols-1 sm:grid-cols-5 gap-2 mb-4">
                <input
                  type="date"
                  required
                  value={novaDespesa.data}
                  onChange={(e) => setNovaDespesa({ ...novaDespesa, data: e.target.value })}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
                <input
                  type="text"
                  required
                  value={novaDespesa.descricao}
                  onChange={(e) => setNovaDespesa({ ...novaDespesa, descricao: e.target.value })}
                  placeholder="Descrição (ex: Aluguel da sala)"
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm sm:col-span-2"
                />
                <input
                  type="text"
                  value={novaDespesa.categoria}
                  onChange={(e) => setNovaDespesa({ ...novaDespesa, categoria: e.target.value })}
                  placeholder="Categoria (ex: Aluguel)"
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
                <select
                  value={novaDespesa.poloId}
                  onChange={(e) => setNovaDespesa({ ...novaDespesa, poloId: e.target.value })}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                >
                  <option value="">Geral (todos os polos)</option>
                  {LOCALIZACOES.map((polo) => (
                    <option key={polo.id} value={polo.id}>{polo.nome}</option>
                  ))}
                </select>
                <div className="flex gap-2 sm:col-span-5">
                  <input
                    type="text"
                    required
                    inputMode="decimal"
                    value={novaDespesa.valor}
                    onChange={(e) => setNovaDespesa({ ...novaDespesa, valor: e.target.value })}
                    placeholder="Valor (R$)"
                    className="px-3 py-2 border border-slate-300 rounded-lg text-sm w-32"
                  />
                  <button
                    type="submit"
                    disabled={salvandoDespesa}
                    className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-bold transition"
                  >
                    {salvandoDespesa ? 'Salvando...' : 'Adicionar despesa'}
                  </button>
                </div>
              </form>

              {despesasCadastradas.length === 0 ? (
                <p className="text-xs text-slate-400">Nenhuma despesa cadastrada ainda.</p>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {despesasCadastradas
                    .slice()
                    .sort((a, b) => (a.data < b.data ? 1 : -1))
                    .map((d) => (
                      <div key={d.id} className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 truncate">{d.descricao}</p>
                          <p className="text-slate-500">
                            {new Date(`${d.data}T00:00:00`).toLocaleDateString('pt-BR')} · {d.categoria || 'Outras'}
                            {d.poloId && ` · ${LOCALIZACOES.find((l) => l.id === d.poloId)?.nome || d.poloId}`}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-bold text-red-700">R$ {Number(d.valor || 0).toFixed(2)}</span>
                          <button
                            type="button"
                            onClick={() => removerDespesa(d.id)}
                            className="text-slate-400 hover:text-red-500 font-bold"
                            title="Excluir despesa"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              <h3 className="text-sm font-bold uppercase tracking-wide text-slate-700 mb-3 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600" /> Metas de Faturamento por Polo/Mês
              </h3>
              <form onSubmit={adicionarOuAtualizarMeta} className="grid grid-cols-1 sm:grid-cols-4 gap-2 mb-1">
                <select
                  required
                  value={novaMeta.poloId}
                  onChange={(e) => setNovaMeta({ ...novaMeta, poloId: e.target.value })}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                >
                  <option value="">Selecione o polo...</option>
                  {LOCALIZACOES.map((polo) => (
                    <option key={polo.id} value={polo.id}>{polo.nome}</option>
                  ))}
                </select>
                <input
                  type="month"
                  required
                  value={novaMeta.mes}
                  onChange={(e) => setNovaMeta({ ...novaMeta, mes: e.target.value })}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
                <input
                  type="text"
                  required
                  inputMode="decimal"
                  value={novaMeta.valorMeta}
                  onChange={(e) => setNovaMeta({ ...novaMeta, valorMeta: e.target.value })}
                  placeholder="Meta (R$)"
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
                <button
                  type="submit"
                  disabled={salvandoMeta}
                  className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-bold transition"
                >
                  {salvandoMeta ? 'Salvando...' : 'Salvar meta'}
                </button>
              </form>
              <p className="text-[11px] text-slate-400 mb-3">Cadastrar de novo a meta do mesmo polo/mês atualiza o valor (não duplica).</p>

              {metasCadastradas.length === 0 ? (
                <p className="text-xs text-slate-400">Nenhuma meta cadastrada ainda.</p>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {metasCadastradas
                    .slice()
                    .sort((a, b) => (a.mes < b.mes ? 1 : -1))
                    .map((m) => (
                      <div key={m.id} className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800">{LOCALIZACOES.find((l) => l.id === m.poloId)?.nome || m.poloId}</p>
                          <p className="text-slate-500">{m.mes}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-bold text-emerald-700">R$ {Number(m.valorMeta || 0).toFixed(2)}</span>
                          <button
                            type="button"
                            onClick={() => removerMeta(m.id)}
                            className="text-slate-400 hover:text-red-500 font-bold"
                            title="Excluir meta"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
  );
}
