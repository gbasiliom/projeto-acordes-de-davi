import { normalizarTexto } from '../regras.mjs';
import { useEffect } from 'react';

// Hook dos portais do aluno e da igreja (dados derivados e confirmação de Pix) — extraído do App.jsx (etapa 3 da divisão), sem mudar comportamento:
// estado e handlers deste domínio, recebendo por parâmetro o que vem de fora dele.
export default function usePortal({ usuario, agendamentos, minhaIgreja, pixEmAndamento, setPixEmAndamento, setDadosPix, igrejaComPixAberto, igrejasCadastradas, setIgrejaComPixAberto, setDadosPixIgreja }) {
  // Agendamentos do próprio aluno logado (as regras do Firestore já garantem
  // que "agendamentos" só traz os dele quando não é admin, mas filtramos de novo por clareza)
  const meusAgendamentos = usuario ? agendamentos.filter(item => item.uid === usuario.uid) : [];

  // E-mail compartilhado (irmãos, pai com filhos): o mesmo login pode ter mais de um aluno.
  const nomesNoMeuLogin = Array.from(new Map(
    meusAgendamentos.filter(i => normalizarTexto(i.nome)).map(i => [normalizarTexto(i.nome), i.nome.trim()])
  ).values());

  const loginCompartilhado = nomesNoMeuLogin.length > 1;

  const saudacaoPortal = nomesNoMeuLogin.length > 1
    ? `${nomesNoMeuLogin.slice(0, -1).join(', ')} e ${nomesNoMeuLogin[nomesNoMeuLogin.length - 1]}`
    : (nomesNoMeuLogin[0] || 'aluno(a)');

  const meusInstrumentos = new Set(meusAgendamentos.map(i => i.instrumento));

  // Igreja logada no Portal da Igreja e os alunos do polo que ela mantém — as regras do
  // Firestore já garantem que "agendamentos" só traz os alunos daquele polo pra essa
  // conta (nunca os alunos de outro polo), igual já acontece pro aluno individual.
  // ("minhaIgreja" agora é calculado bem mais acima, junto com "souAdmin"/"souIgreja",
  // porque o efeito que busca agendamentos/presenças/avaliações precisa dele.)
  const meusAlunosIgreja = minhaIgreja ? agendamentos.filter(item => item.local === minhaIgreja.poloId) : [];

  // Assim que o webhook do Mercado Pago confirmar o pagamento (marcando "pago" no
  // Firestore), o onSnapshot dos agendamentos já traz isso em tempo real — então só
  // fecha sozinho a tela do QR Code do Pix quando detectar que aquele agendamento virou
  // pago, sem precisar o aluno recarregar a página.
  useEffect(() => {
    if (!pixEmAndamento) return;
    const item = agendamentos.find(a => a.id === pixEmAndamento);
    if (item && item.pago) {
      setPixEmAndamento(null);
      setDadosPix(null);
    }
  }, [agendamentos, pixEmAndamento]);

  // Mesma lógica de fechar sozinho, só que pro Pix da igreja (fecha quando o webhook
  // marcar aquela igreja como paga).
  useEffect(() => {
    if (!igrejaComPixAberto) return;
    const igreja = igrejasCadastradas.find(i => i.id === igrejaComPixAberto);
    if (igreja && igreja.pago) {
      setIgrejaComPixAberto(null);
      setDadosPixIgreja(null);
    }
  }, [igrejasCadastradas, igrejaComPixAberto]);

  return { meusAgendamentos, nomesNoMeuLogin, loginCompartilhado, saudacaoPortal, meusInstrumentos, meusAlunosIgreja };
}
