import React from 'react';
import { CheckSquare, MapPin, Square, Trash2 } from 'lucide-react';
import { formatarDataCalendario, gerarDatasDaTurma, paraISO } from '../regras.mjs';

// Aba "pauta" — extraída do App.jsx (etapa 2 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function AbaPauta({ INSTRUMENTOS, LOCALIZACOES, agendamentos, datasSelecionadasPauta, diaDoAgendamento, faltaEmEdicao, filtroInstrumentoPauta, filtroLocalPauta, marcarFaltaData, marcarPresencaData, presencaNaData, removerPresencaData, setDatasSelecionadasPauta, setFaltaEmEdicao, setFiltroInstrumentoPauta, setFiltroLocalPauta }) {
  return (
          <div className="space-y-6 bg-white p-6 rounded-xl shadow-sm border border-slate-200">
            <div>
              <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                <CheckSquare className="w-6 h-6 text-emerald-600" /> Pauta de Chamada de Alunos
              </h2>
              <p className="text-xs text-slate-500">
                Escolha a data da aula — o calendário é gerado sozinho a partir da data de início das aulas de cada
                polo (aba Horários) — e marque quem esteve presente, separado por polo e por turma. Depois de 15
                minutos do horário da aula de hoje, quem ainda não foi marcado vira "Falta" automaticamente — dá pra
                corrigir pra Presente ou adicionar uma justificativa à falta a qualquer momento.
              </p>
            </div>

            {agendamentos.length > 0 && (
              <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Filtrar por Polo</label>
                <select
                  value={filtroLocalPauta}
                  onChange={(e) => setFiltroLocalPauta(e.target.value)}
                  className="w-full sm:w-72 px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="todos">Todos os Polos</option>
                  {LOCALIZACOES.map(l => (
                    <option key={l.id} value={l.id}>{l.nome}</option>
                  ))}
                </select>
              </div>
            )}

            {agendamentos.length > 0 && (
              <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Filtrar por Instrumento</label>
                <select
                  value={filtroInstrumentoPauta}
                  onChange={(e) => setFiltroInstrumentoPauta(e.target.value)}
                  className="w-full sm:w-72 px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="todos">Todos os Instrumentos</option>
                  {INSTRUMENTOS.map(inst => (
                    <option key={inst.id} value={inst.id}>{inst.nome}</option>
                  ))}
                </select>
              </div>
            )}

            {agendamentos.length === 0 ? (
              <div className="text-center py-12 text-slate-400">Nenhum aluno cadastrado ainda.</div>
            ) : (
              <div className="space-y-8">
                {[
                  ...LOCALIZACOES,
                  // Cobre um agendamento cujo polo foi removido/renomeado e não bate com
                  // nenhum id de LOCALIZACOES — assim ele não desaparece da pauta, só cai
                  // num grupo "Outros" no final.
                  { id: '__outros__', nome: 'Outros' }
                ].filter((polo) => filtroLocalPauta === 'todos' || polo.id === filtroLocalPauta).map((polo) => {
                  const alunosDoPolo = agendamentos.filter((item) => (
                    polo.id === '__outros__'
                      ? !LOCALIZACOES.some((l) => l.id === item.local)
                      : item.local === polo.id
                  )).filter((item) => filtroInstrumentoPauta === 'todos' || item.instrumento === filtroInstrumentoPauta).sort((a, b) => (
                    (a.horario || a.horarioLabel || '').localeCompare(b.horario || b.horarioLabel || '')
                  ) || (a.nome || '').localeCompare(b.nome || ''));
                  if (alunosDoPolo.length === 0) return null;

                  // Agrupa os alunos do polo por turma (instrumento + dia) — o mesmo
                  // agrupamento que já existe na grade de horários, só que a partir do
                  // que ficou salvo no cadastro de cada aluno.
                  const turmasDoGrupo = new Map();
                  // Com filtro de instrumento escolhido, junta todos os alunos desse instrumento
                  // na mesma lista, mesmo que tenham dias diferentes ("*" = todos os dias).
                  alunosDoPolo.forEach((item) => {
                    const chaveTurma = filtroInstrumentoPauta !== 'todos'
                      ? `${item.instrumento}|*`
                      : `${item.instrumento}|${diaDoAgendamento(item) || 'sem-dia'}`;
                    if (!turmasDoGrupo.has(chaveTurma)) turmasDoGrupo.set(chaveTurma, []);
                    turmasDoGrupo.get(chaveTurma).push(item);
                  });

                  return (
                    <div key={polo.id}>
                      <h3 className="text-sm font-bold text-emerald-800 uppercase tracking-wide flex items-center gap-2 mb-2 pb-2 border-b border-emerald-100">
                        <MapPin className="w-4 h-4" /> {polo.nome}
                        <span className="text-xs font-medium text-slate-400 normal-case">
                          ({alunosDoPolo.length} {alunosDoPolo.length === 1 ? 'aluno' : 'alunos'})
                        </span>
                      </h3>

                      {!polo.dataInicioAulas ? (
                        <div className="bg-amber-50 border border-amber-200 text-amber-700 text-xs rounded-lg p-3">
                          {polo.id === '__outros__'
                            ? 'Esses alunos não estão com um polo válido no cadastro — corrija o polo deles na aba Gestão pra aparecer o calendário de datas aqui.'
                            : <>Defina a <strong>data de início das aulas</strong> desse polo na aba Horários pra gerar o calendário de datas aqui.</>}
                        </div>
                      ) : (
                        <div className="space-y-5">
                          {Array.from(turmasDoGrupo.entries()).map(([chaveTurma, alunosDaTurma]) => {
                            const [instrumentoTurma, diaTurma] = chaveTurma.split('|');
                            const modoInstrumento = diaTurma === '*';
                            const diasDaTurma = modoInstrumento
                              ? [...new Set(alunosDaTurma.map((i) => diaDoAgendamento(i) || 'sem-dia'))]
                              : [diaTurma];
                            const datasPorDia = new Map(diasDaTurma.map((d) => [d, gerarDatasDaTurma({ dia: d }, polo.dataInicioAulas)]));
                            const datas = [...new Set(diasDaTurma.flatMap((d) => datasPorDia.get(d)))].sort();
                            const chaveEstado = `${polo.id}|${chaveTurma}`;
                            const hojeIso = paraISO(new Date());
                            const dataEscolhida = datasSelecionadasPauta[chaveEstado]
                              || datas.find((d) => d >= hojeIso)
                              || datas[datas.length - 1]
                              || '';

                            return (
                              <div key={chaveTurma} className="border border-slate-200 rounded-lg p-4">
                                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                                  <div>
                                    <p className="text-sm font-bold text-slate-700 capitalize">
                                      {instrumentoTurma} — {modoInstrumento ? 'todos os dias' : (diaTurma !== 'sem-dia' ? diaTurma : 'Horário não definido')}
                                    </p>
                                    <p className="text-xs text-slate-400">
                                      {alunosDaTurma.length} {alunosDaTurma.length === 1 ? 'aluno' : 'alunos'}
                                      {modoInstrumento && diasDaTurma.filter((d) => d !== 'sem-dia').length > 0 && (
                                        <> · {diasDaTurma.filter((d) => d !== 'sem-dia').join(', ')}</>
                                      )}
                                    </p>
                                  </div>
                                  {datas.length > 0 ? (
                                    <div>
                                      <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">Data da aula</label>
                                      <select
                                        value={dataEscolhida}
                                        onChange={(e) => setDatasSelecionadasPauta({ ...datasSelecionadasPauta, [chaveEstado]: e.target.value })}
                                        className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                                      >
                                        {datas.map((d) => (
                                          <option key={d} value={d}>{formatarDataCalendario(d)}</option>
                                        ))}
                                      </select>
                                    </div>
                                  ) : (
                                    <p className="text-xs text-slate-400 italic max-w-xs text-right">
                                      Não consegui reconhecer o dia da semana dessa turma ("{diaTurma}") — confira o texto do horário na aba Horários.
                                    </p>
                                  )}
                                </div>

                                {dataEscolhida && (
                                  <div className="rounded-lg border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                                    <div className="hidden sm:flex items-center justify-between bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 uppercase">
                                      <span>Aluno</span>
                                      <span>Presença em {formatarDataCalendario(dataEscolhida)}</span>
                                    </div>
                                    {alunosDaTurma.map((item) => {
                                      const registro = presencaNaData(item.id, dataEscolhida);
                                      const presente = !!registro?.presente;
                                      const falta = !!registro && !registro.presente;
                                      const caixaAberta = faltaEmEdicao?.agendamentoId === item.id && faltaEmEdicao?.dataIso === dataEscolhida;
                                      const situacao = presente ? 'Presente' : falta ? 'Falta' : 'Ainda não marcado';
                                      const temAulaNaData = !modoInstrumento || (datasPorDia.get(diaDoAgendamento(item) || 'sem-dia') || []).includes(dataEscolhida);
                                      const diaHorario = `${diaDoAgendamento(item) || 'Dia não definido'} · ${item.horarioLabel || item.horario || 'horário a combinar'}`;
                                      if (!temAulaNaData) {
                                        return (
                                          <div key={item.id} className="px-3 py-2.5 bg-slate-50/60">
                                            <p className="font-bold text-slate-400 text-sm truncate">{item.nome}</p>
                                            <p className="text-[11px] text-slate-400">{diaHorario} · sem aula nesta data</p>
                                          </div>
                                        );
                                      }
                                      return (
                                        <div key={item.id} className="px-3 py-2.5 hover:bg-slate-50 transition">
                                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                            <div className="min-w-0">
                                              <p className="font-bold text-slate-800 text-sm truncate">{item.nome}</p>
                                              {modoInstrumento && <p className="text-[11px] text-slate-500">{diaHorario}</p>}
                                              <p className={`text-[11px] ${presente ? 'text-emerald-700 font-semibold' : falta ? 'text-red-600 font-semibold' : 'text-slate-400'}`}>
                                                {situacao}
                                                {falta && registro?.automatico && <span className="text-amber-600"> · automático (15 min sem chamada)</span>}
                                                {falta && registro?.justificativa && <span className="italic text-slate-500"> · "{registro.justificativa}"</span>}
                                              </p>
                                            </div>

                                            {!caixaAberta && (
                                              <div className="flex items-center gap-1.5 shrink-0">
                                                <div className="inline-flex rounded-lg overflow-hidden border border-slate-200">
                                                  <button
                                                    type="button"
                                                    onClick={() => marcarPresencaData(item, dataEscolhida)}
                                                    className={`px-3 py-1.5 text-xs font-bold transition inline-flex items-center gap-1.5 ${presente ? 'bg-emerald-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}
                                                  >
                                                    <CheckSquare className="w-3.5 h-3.5" /> Presente
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => setFaltaEmEdicao({ agendamentoId: item.id, dataIso: dataEscolhida, justificativa: registro?.justificativa || '' })}
                                                    className={`px-3 py-1.5 text-xs font-bold transition inline-flex items-center gap-1.5 border-l border-slate-200 ${falta ? 'bg-red-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}
                                                  >
                                                    <Square className="w-3.5 h-3.5" /> Falta
                                                  </button>
                                                </div>
                                                {registro && (
                                                  <button
                                                    type="button"
                                                    onClick={() => removerPresencaData(item.id, dataEscolhida)}
                                                    title="Remover marcação (volta pro estado não marcado)"
                                                    className="text-slate-400 hover:text-red-500 p-1.5 rounded-lg hover:bg-red-50 transition"
                                                  >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                  </button>
                                                )}
                                              </div>
                                            )}
                                          </div>

                                          {caixaAberta && (
                                            <div className="mt-2 flex flex-col gap-1.5 max-w-sm">
                                              <textarea
                                                value={faltaEmEdicao.justificativa}
                                                onChange={(e) => setFaltaEmEdicao({ ...faltaEmEdicao, justificativa: e.target.value })}
                                                placeholder="Justificativa (opcional)"
                                                rows={2}
                                                className="w-full px-2 py-1 border border-slate-300 rounded text-xs"
                                              />
                                              <div className="flex gap-2 justify-end">
                                                <button
                                                  type="button"
                                                  onClick={() => setFaltaEmEdicao(null)}
                                                  className="text-slate-500 hover:text-slate-700 text-xs font-semibold px-2 py-1"
                                                >
                                                  Cancelar
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => { marcarFaltaData(item, dataEscolhida, faltaEmEdicao.justificativa, false); setFaltaEmEdicao(null); }}
                                                  className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-3 py-1 rounded"
                                                >
                                                  Confirmar falta
                                                </button>
                                              </div>
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
  );
}
