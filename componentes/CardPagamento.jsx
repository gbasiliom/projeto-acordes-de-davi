import React from 'react';
import { individualUsaCicloDoPolo, calcularVencimentoPeriodico, cicloVencimentoDiasDoPolo, calcularVencimentoPorAulas, paraDataLocal, valorSugeridoRecibo } from '../regras.mjs';
import { Printer } from 'lucide-react';

// Card de pagamento de um aluno — extraído do App.jsx (etapa 3 da divisão).
// Componente de topo (identidade estável), então os campos não perdem o foco ao digitar.
export default function CardPagamento({ item, LOCALIZACOES, alterarTipoPagamento, alterarFormaPagamento, alterarDataPagamento, diaDoAgendamento, alterarValorAulaCombinado, alterarValorCombinado, alternarPagamento, abrirRecibo }) {
  return (
    <div key={item.id} className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col justify-between gap-3">
      <div>
        <h3 className="font-bold text-slate-800 text-base">{item.nome}</h3>
        <p className="text-xs text-slate-500 mt-0.5 uppercase">{LOCALIZACOES.find(l => l.id === item.local)?.nome} - {item.instrumento}</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Tipo</label>
          <select
            value={item.tipoPagamento || 'pacote'}
            onChange={(e) => alterarTipoPagamento(item.id, e.target.value)}
            className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
          >
            <option value="pacote">Pacote</option>
            <option value="individual">Individual</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Forma</label>
          <select
            value={item.formaPagamento || 'pix'}
            onChange={(e) => alterarFormaPagamento(item.id, e.target.value)}
            className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
          >
            <option value="pix">Pix</option>
            <option value="dinheiro">Dinheiro</option>
            <option value="outro">Outro</option>
          </select>
        </div>
      </div>

      <div>
        <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Data do pagamento</label>
        <input
          type="date"
          value={item.dataPagamento || ''}
          onChange={(e) => alterarDataPagamento(item.id, e.target.value)}
          className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
        />
      </div>

      {(item.tipoPagamento || 'pacote') === 'individual' && (
        <p className="text-[10px] text-slate-500">
          {item.pago ? 'Próximo vencimento' : 'Vencimento'}:{' '}
          <span className="font-bold text-slate-700">
            {(() => {
              const polo = LOCALIZACOES.find(l => l.id === item.local);
              if (!polo?.dataInicioAulas) return 'defina a "Data de início das aulas" desse polo na aba Horários';
              const calculo = individualUsaCicloDoPolo(item.local)
                ? calcularVencimentoPeriodico(polo.dataInicioAulas, cicloVencimentoDiasDoPolo(item.local), 0, !!item.pago)
                : calcularVencimentoPorAulas({ dia: diaDoAgendamento(item) }, polo.dataInicioAulas, 5, !!item.pago);
              return calculo?.vencimento ? paraDataLocal(calculo.vencimento).toLocaleDateString('pt-BR') : 'não deu pra calcular ainda';
            })()}
          </span>
        </p>
      )}

      {(item.tipoPagamento || 'pacote') === 'individual' && (
        <div>
          <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Valor da aula combinado (R$)</label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={item.valorAulaCombinado ?? ''}
            onChange={(e) => alterarValorAulaCombinado(item.id, e.target.value)}
            placeholder="padrão do polo"
            className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
          />
          <p className="text-[10px] text-slate-400 mt-0.5">
            {item.valorAulaCombinado ? 'É esse valor que vale na cobrança por chamada e no recibo.' : 'Vazio = valor padrão do polo.'}
          </p>
        </div>
      )}

      <div>
        <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">Valor combinado (R$) — pro Pix online</label>
        <div className="flex items-center gap-2">
          <input
            type="number"
            step="0.01"
            min="0"
            value={item.valorCombinado ?? ''}
            onChange={(e) => alterarValorCombinado(item.id, e.target.value)}
            placeholder="0,00"
            className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
          />
          <button
            type="button"
            onClick={() => alterarValorCombinado(item.id, String(valorSugeridoRecibo(item, LOCALIZACOES.find(l => l.id === item.local))))}
            className="shrink-0 text-[10px] font-semibold text-emerald-700 hover:text-emerald-900 underline whitespace-nowrap"
          >
            usar sugestão
          </button>
        </div>
        <p className="text-[10px] text-slate-400 mt-0.5">
          {item.valorCombinado ? 'O aluno já pode pagar esse valor pelo Portal do Aluno.' : 'Sem valor definido, o aluno não vê o botão de pagar online ainda.'}
        </p>
      </div>

      <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
        <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${item.pago ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
          {item.pago ? 'PAGO ✓' : 'PENDENTE ✕'}
        </span>
        <button
          onClick={() => alternarPagamento(item.id, item.pago)}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${item.pago ? 'bg-amber-600 hover:bg-amber-700 text-white' : 'bg-green-600 hover:bg-green-700 text-white'}`}
        >
          {item.pago ? 'Marcar Pendente' : 'Marcar como Pago'}
        </button>
      </div>

      {item.dataPagamento && (
        (item.tipoPagamento || 'pacote') === 'individual' ? (
          <button
            onClick={() => abrirRecibo(item)}
            className="w-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" /> Gerar Recibo
          </button>
        ) : (
          <p className="text-[11px] text-slate-400 italic text-center">
            Pagamento em pacote — o recibo sai em nome da igreja mantenedora, na aba Igrejas.
          </p>
        )
      )}
    </div>
  );
}
