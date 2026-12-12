import React from 'react';
import { AlertTriangle, CheckCircle, ChevronDown, Download, FileText, KeyRound, Pencil, PlusCircle, Settings, Trash2, Users } from 'lucide-react';
import { formatarHorario } from '../utilitarios.mjs';
import { nomeInstrumento } from '../constantes.mjs';
import { normalizarTexto } from '../regras.mjs';

// Aba "gerenciar" — extraída do App.jsx (etapa 2 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function AbaGerenciar({ INSTRUMENTOS, LOCALIZACOES, agendamentos, agendamentosFiltrados, alunosAcessoManual, aprovarGrupoDuplicado, buscaAcessoManual, contasLogin, contatosUnicosPorPolo, corrigindoAcesso, corrigirCasosClaros, descreverAula, diaDoAgendamento, excluirAgendamento, exportarContatosPdfPolo, exportarContatosPdfTodosPolos, exportarContatosPolo, exportarContatosTodosPolos, filtroInstrumento, filtroLocal, gruposAcessoPortal, gruposDuplicados, iniciarAdicaoHorario, iniciarEdicaoAluno, mensagemAcesso, mostrarCompartilhadosAprovados, mostrarSemLogin, painelAcessoAberto, renderCompartilhado, renderEscolhaConta, selecaoAcessoManual, setAbaAtiva, setBuscaAcessoManual, setFiltroInstrumento, setFiltroLocal, setMensagemAcesso, setMostrarCompartilhadosAprovados, setMostrarSemLogin, setPainelAcessoAberto, setSelecaoAcessoManual, souAdmin }) {
  return (
          <div className="space-y-6 bg-white p-6 rounded-xl shadow-sm border border-slate-200">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-600 to-emerald-700 flex items-center justify-center shadow-sm shrink-0">
                  <Settings className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-800">Painel de Gestão Geral</h2>
                  <p className="text-xs text-slate-500">Gerencie todos os alunos cadastrados.</p>
                </div>
              </div>
              <button
                onClick={() => setAbaAtiva('novo')}
                className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition flex items-center gap-2 shadow-sm shrink-0"
              >
                <PlusCircle className="w-4 h-4" /> Adicionar Novo Aluno
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-3">
              <div className="flex items-center gap-3">
                <Users className="w-6 h-6 text-emerald-600 shrink-0" />
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Exportar contatos por polo (pra WhatsApp)</h3>
                  <p className="text-xs text-slate-500">
                    Baixa um arquivo .vcf (cartão de contato) por polo. Importe esse arquivo no app de
                    Contatos do seu celular — os alunos aparecem como contatos normais e daí já dá pra
                    selecionar todos de um polo de uma vez pra criar um grupo ou lista de transmissão no WhatsApp.
                    Também dá pra baixar a mesma lista em PDF, pra imprimir ou compartilhar.
                  </p>
                </div>
              </div>
              {contatosUnicosPorPolo.size === 0 ? (
                <p className="text-xs text-slate-400 italic">Nenhum aluno com telefone cadastrado ainda.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {LOCALIZACOES.map(local => {
                    const qtd = contatosUnicosPorPolo.get(local.id)?.size || 0;
                    if (qtd === 0) return null;
                    return (
                      <div key={local.id} className="inline-flex items-stretch rounded-lg overflow-hidden border border-slate-300 shadow-sm">
                        <button
                          onClick={() => exportarContatosPolo(local.id)}
                          title={`Baixar contatos (.vcf) — ${local.nome}`}
                          className="bg-white hover:bg-slate-100 text-slate-700 px-3 py-2 text-xs font-semibold transition inline-flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" /> {local.nome} ({qtd})
                        </button>
                        <button
                          onClick={() => exportarContatosPdfPolo(local.id)}
                          title={`Baixar contatos (.pdf) — ${local.nome}`}
                          className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-2 text-xs font-semibold transition inline-flex items-center gap-1 border-l border-slate-300"
                        >
                          <FileText className="w-3.5 h-3.5" /> PDF
                        </button>
                      </div>
                    );
                  })}
                  <div className="inline-flex items-stretch rounded-lg overflow-hidden shadow-sm">
                    <button
                      onClick={exportarContatosTodosPolos}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 text-xs font-semibold transition inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" /> Todos os polos (um arquivo só)
                    </button>
                    <button
                      onClick={exportarContatosPdfTodosPolos}
                      title="Baixar contatos (.pdf) — todos os polos"
                      className="bg-emerald-800 hover:bg-emerald-900 text-white px-2.5 py-2 text-xs font-semibold transition inline-flex items-center gap-1 border-l border-emerald-600"
                    >
                      <FileText className="w-3.5 h-3.5" /> PDF
                    </button>
                  </div>
                </div>
              )}
            </div>

            {souAdmin && (() => {
              const { divergentes, semLogin, compartilhadosPendentes, compartilhadosAprovados } = gruposAcessoPortal;
              const claros = divergentes.filter(g => g.obvio).length;
              const temProblema = divergentes.length > 0 || compartilhadosPendentes.length > 0;
              return (
                <div className={`p-4 rounded-xl border space-y-3 ${temProblema ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-200'}`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <KeyRound className={`w-5 h-5 shrink-0 ${temProblema ? 'text-amber-600' : 'text-slate-500'}`} />
                      <div>
                        <h3 className={`text-sm font-bold ${temProblema ? 'text-amber-900' : 'text-slate-700'}`}>Acesso ao Portal do Aluno</h3>
                        <p className="text-xs text-slate-600">
                          {divergentes.length > 0
                            ? `${divergentes.length} aluno(s) com aula que não aparece no portal`
                            : 'Nenhum aluno com aula fora do portal'}
                          {compartilhadosPendentes.length > 0 ? ` · ${compartilhadosPendentes.length} e-mail(s) compartilhado(s) aguardando aprovação` : ''}
                          {semLogin.length > 0 ? ` · ${semLogin.length} aluno(s) ainda sem login` : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => { setPainelAcessoAberto(v => !v); setMensagemAcesso(null); }}
                      className="bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1 shrink-0"
                    >
                      <ChevronDown className={`w-3.5 h-3.5 transition ${painelAcessoAberto ? 'rotate-180' : ''}`} />
                      {painelAcessoAberto ? 'Fechar' : 'Revisar e corrigir'}
                    </button>
                  </div>

                  {painelAcessoAberto && (
                    <div className="space-y-4">
                      <p className="text-xs text-slate-600">
                        O portal mostra só as aulas ligadas ao login do aluno. Quando o mesmo aluno tem uma aula sem login (ex.: veio da migração/planilha) ou com outro login (cadastrou 2 vezes com e-mails diferentes), essa aula some do portal dele. Corrigir aqui só liga as aulas ao login certo — nada é apagado, e presenças e avaliações vão junto.
                      </p>

                      {mensagemAcesso && (
                        <div className={`text-xs p-2.5 rounded border ${mensagemAcesso.tipo === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>
                          {mensagemAcesso.texto}
                        </div>
                      )}

                      {compartilhadosPendentes.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-bold text-slate-700 uppercase">E-mail compartilhado — aguardando aprovação</p>
                          <p className="text-xs text-slate-500">
                            Alunos diferentes entraram com o mesmo e-mail (irmãos, pai com filhos, banda). Eles já estão usando — aprove se estiver tudo certo, ou tire do e-mail quem não devia estar ali.
                          </p>
                          {compartilhadosPendentes.map(renderCompartilhado)}
                        </div>
                      )}

                      {divergentes.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <p className="text-xs font-bold text-slate-700 uppercase">Aulas fora do portal (mesmo aluno)</p>
                            {claros > 0 && (
                              <button
                                onClick={corrigirCasosClaros}
                                disabled={corrigindoAcesso !== null}
                                className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-3 py-1.5 rounded text-xs font-medium transition inline-flex items-center gap-1"
                              >
                                <CheckCircle className="w-3.5 h-3.5" /> Corrigir os {claros} caso(s) claro(s) de uma vez
                              </button>
                            )}
                          </div>
                          {divergentes.map(g => (
                            <div key={g.chave} className="bg-white border border-amber-200 rounded-lg p-3 space-y-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-xs font-bold text-slate-800">{g.itens[0].nome}{g.itens[0].telefone ? ` · ${g.itens[0].telefone}` : ''}</p>
                                {g.uids.length > 1 && <span className="text-[10px] font-semibold uppercase bg-red-100 text-red-700 px-1.5 py-0.5 rounded">{g.uids.length} logins diferentes</span>}
                                {g.semUid > 0 && <span className="text-[10px] font-semibold uppercase bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">{g.semUid} aula(s) sem login</span>}
                                {!g.claro && <span className="text-[10px] font-semibold uppercase bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">confira: telefone faltando</span>}
                              </div>
                              <div className="space-y-1">
                                {g.itens.map(item => (
                                  <div key={item.id} className="text-xs bg-slate-50 border border-slate-200 rounded px-2 py-1.5 text-slate-600 flex justify-between gap-2">
                                    <span>{descreverAula(item)}</span>
                                    <span className={`shrink-0 ${item.uid ? 'text-emerald-700' : 'text-amber-700'}`}>
                                      {item.uid ? (contasLogin[item.uid]?.email || 'com login') : 'sem login'}
                                    </span>
                                  </div>
                                ))}
                              </div>
                              {renderEscolhaConta(g.chave, g.itens)}
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                        <p className="text-xs font-bold text-slate-700 uppercase">Correção manual</p>
                        <p className="text-xs text-slate-500">
                          Para quando o nome ou telefone foi digitado diferente em cada aula (e por isso não apareceu acima), ou para colocar 2 ou mais alunos no mesmo e-mail. Busque, marque as aulas e escolha o login — se forem alunos diferentes, o sistema pede sua confirmação.
                        </p>
                        <input
                          type="text"
                          placeholder="Buscar aluno pelo nome (ex.: Abner)"
                          value={buscaAcessoManual}
                          onChange={(e) => setBuscaAcessoManual(e.target.value)}
                          className="w-full sm:w-80 px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                        />
                        {alunosAcessoManual.length > 0 && (
                          <div className="space-y-1 max-h-64 overflow-y-auto">
                            {alunosAcessoManual.map(item => (
                              <label key={item.id} className="flex items-center gap-2 text-xs bg-slate-50 border border-slate-200 rounded px-2 py-1.5 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={selecaoAcessoManual.includes(item.id)}
                                  onChange={(e) => setSelecaoAcessoManual(prev => e.target.checked ? [...prev, item.id] : prev.filter(id => id !== item.id))}
                                />
                                <span className="text-slate-700 font-medium">{item.nome}</span>
                                <span className="text-slate-500">{descreverAula(item)}</span>
                                <span className={`ml-auto shrink-0 ${item.uid ? 'text-emerald-700' : 'text-amber-700'}`}>
                                  {item.uid ? (contasLogin[item.uid]?.email || 'com login') : 'sem login'}
                                </span>
                              </label>
                            ))}
                          </div>
                        )}
                        {normalizarTexto(buscaAcessoManual).length >= 2 && alunosAcessoManual.length === 0 && (
                          <p className="text-xs text-slate-400">Nenhum aluno com esse nome.</p>
                        )}
                        {selecaoAcessoManual.length > 0 &&
                          renderEscolhaConta('manual', agendamentos.filter(a => selecaoAcessoManual.includes(a.id)))}
                      </div>

                      {compartilhadosAprovados.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-slate-700 uppercase">E-mails compartilhados aprovados ({compartilhadosAprovados.length})</p>
                            <button onClick={() => setMostrarCompartilhadosAprovados(v => !v)} className="text-xs text-emerald-700 hover:underline">
                              {mostrarCompartilhadosAprovados ? 'Esconder' : 'Mostrar'}
                            </button>
                          </div>
                          {mostrarCompartilhadosAprovados && compartilhadosAprovados.map(renderCompartilhado)}
                        </div>
                      )}

                      {semLogin.length > 0 && (
                        <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-slate-700 uppercase">Alunos sem login ({semLogin.length})</p>
                            <button
                              onClick={() => setMostrarSemLogin(v => !v)}
                              className="text-xs text-emerald-700 hover:underline"
                            >
                              {mostrarSemLogin ? 'Esconder' : 'Mostrar'}
                            </button>
                          </div>
                          <p className="text-xs text-slate-500">
                            Esses alunos não conseguem entrar no portal (nenhuma aula deles tem login). Defina um e-mail e senha pra liberar — todas as aulas do aluno ficam no mesmo login.
                          </p>
                          {mostrarSemLogin && semLogin.map(g => (
                            <div key={g.chave} className="border border-slate-200 rounded-lg p-2.5 space-y-2">
                              <p className="text-xs font-bold text-slate-800">{g.itens[0].nome}{g.itens[0].telefone ? ` · ${g.itens[0].telefone}` : ''}</p>
                              {g.itens.map(item => (
                                <p key={item.id} className="text-xs text-slate-500">{descreverAula(item)}</p>
                              ))}
                              {renderEscolhaConta(g.chave, g.itens)}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {gruposDuplicados.length > 0 && (
              <div className="bg-red-50 border border-red-200 p-4 rounded-xl space-y-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
                  <h3 className="text-sm font-bold text-red-900">
                    {gruposDuplicados.length} possível{gruposDuplicados.length > 1 ? 'is' : ''} cadastro{gruposDuplicados.length > 1 ? 's' : ''} duplicado{gruposDuplicados.length > 1 ? 's' : ''} (mesmo nome + telefone)
                  </h3>
                </div>
                <p className="text-xs text-red-700 -mt-2">
                  Revise cada grupo: se for engano, exclua o registro que não devia ficar. Se for de propósito — o mesmo aluno com 2 aulas por semana em dias diferentes — clique em "Não é duplicado" pra tirar o aviso sem excluir nada.
                </p>
                <div className="space-y-3">
                  {gruposDuplicados.map((grupo, i) => (
                    <div key={i} className="bg-white border border-red-200 rounded-lg p-3">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <p className="text-xs font-bold text-slate-700">{grupo[0].nome} · {grupo[0].telefone}</p>
                        <button
                          onClick={() => aprovarGrupoDuplicado(grupo)}
                          className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded text-xs font-medium transition inline-flex items-center gap-1 shrink-0"
                        >
                          <CheckCircle className="w-3 h-3" /> Não é duplicado (aulas diferentes)
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {grupo.map(item => (
                          <div key={item.id} className="flex items-center justify-between gap-3 text-xs bg-slate-50 border border-slate-200 rounded p-2">
                            <span className="text-slate-600">
                              {LOCALIZACOES.find(l => l.id === item.local)?.nome || item.local} · {item.instrumento} · {formatarHorario({ ...item, dia: diaDoAgendamento(item) })} · {item.pago ? 'Pago' : 'Pendente'}
                            </span>
                            <button
                              onClick={() => excluirAgendamento(item.id)}
                              className="bg-red-50 hover:bg-red-100 text-red-600 px-2.5 py-1 rounded text-xs font-medium transition inline-flex items-center gap-1 shrink-0"
                            >
                              <Trash2 className="w-3 h-3" /> Excluir este
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Filtrar por Polo</label>
                <select 
                  value={filtroLocal}
                  onChange={(e) => setFiltroLocal(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="todos">Todos os Polos</option>
                  {LOCALIZACOES.map(l => (
                    <option key={l.id} value={l.id}>{l.nome}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Filtrar por Instrumento</label>
                <select 
                  value={filtroInstrumento}
                  onChange={(e) => setFiltroInstrumento(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="todos">Todos os Instrumentos</option>
                  {INSTRUMENTOS.map((inst) => (
                    <option key={inst.id} value={inst.id}>{nomeInstrumento(inst.id, INSTRUMENTOS)}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase bg-slate-50">
                    <th className="p-3">Aluno</th>
                    <th className="p-3">Polo / Instrumento</th>
                    <th className="p-3">Horário</th>
                    <th className="p-3">Pagamento</th>
                    <th className="p-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {agendamentosFiltrados.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50 transition">
                      <td className="p-3">
                        <div className="font-bold text-slate-800">{item.nome}</div>
                        <div className="text-xs text-slate-500">{item.telefone || 'Sem telefone'}</div>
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
                      <td className="p-3">
                        <span className={`text-xs px-2 py-1 rounded font-medium uppercase ${item.pago ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
                          {item.tipoPagamento || 'pacote'} - {item.pago ? 'Pago' : 'Pendente'}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => iniciarAdicaoHorario(item)}
                            title="Adicionar outro horário pra esse aluno, com o mesmo login — sem recadastrar"
                            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1"
                          >
                            <PlusCircle className="w-3.5 h-3.5" /> Horário
                          </button>
                          <button
                            onClick={() => iniciarEdicaoAluno(item)}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Editar
                          </button>
                          <button
                            onClick={() => excluirAgendamento(item.id)}
                            className="bg-red-50 hover:bg-red-100 text-red-600 px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Excluir
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
  );
}
