// Funções utilitárias puras extraídas do App.jsx (divisão do arquivo, sem mudar
// comportamento): formatação de horário/telefone/data, CSV, contatos (.vcf) e
// download de arquivos de texto. Nenhuma depende de state/props do componente.
// Testes em utilitarios.test.mjs.

// Gera um arquivo .csv (abre certinho no Excel/Planilhas Google, com acentuação) a partir
// de uma lista de colunas e linhas — usa ";" como separador (padrão do Excel em
// português, onde "," já é o separador decimal) e um BOM no início pro Excel reconhecer o
// arquivo como UTF-8 e não embaralhar os acentos.
export const baixarCsv = (nomeArquivo, colunas, linhas) => {
  const escapar = (valor) => {
    const texto = String(valor ?? '');
    return /[",;\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
  };
  const conteudo = '\uFEFF' + [colunas, ...linhas].map((linha) => linha.map(escapar).join(';')).join('\n');
  const blob = new Blob([conteudo], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

// Parser de CSV que respeita campos entre aspas (necessário porque o cabeçalho
// do formulário tem vírgula dentro de um campo, ex: "Possuí violão, bateria...?")
export const parseLinhaCSV = (linha) => {
  const resultado = [];
  let atual = '';
  let dentroAspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (c === '"') {
      if (dentroAspas && linha[i + 1] === '"') {
        atual += '"';
        i++;
      } else {
        dentroAspas = !dentroAspas;
      }
    } else if (c === ',' && !dentroAspas) {
      resultado.push(atual);
      atual = '';
    } else {
      atual += c;
    }
  }
  resultado.push(atual);
  return resultado;
};

// Alunos com horário fixo na grade nova (campos dia/horarioLabel) mostram o dia + horário;
// alunos do cadastro livre antigo (campos data/horario) mostram no formato antigo;
// só cai em "A combinar" quando não existe nenhum dos dois.
export const formatarHorario = (item) => {
  if (item.dia && item.horarioLabel) return `${item.dia} · ${item.horarioLabel}`;
  if (item.data) return `${item.data} às ${item.horario}`;
  return 'A combinar';
};

export const formatarMinutos = (totalMin) => {
  const h = Math.floor(totalMin / 60).toString().padStart(2, '0');
  const m = (totalMin % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
};

// Gera os blocos de horário de um dia a partir de início/fim/duração — ex:
// 08:00 até 13:20 de 40 em 40 min vira ["08:00-08:40", "08:40-09:20", ...]
export const gerarHorarios = (inicio, fim, duracaoMin) => {
  const [hIni, mIni] = inicio.split(':').map(Number);
  const [hFim, mFim] = fim.split(':').map(Number);
  let atual = hIni * 60 + mIni;
  const fimTotal = hFim * 60 + mFim;
  const horarios = [];
  while (atual + duracaoMin <= fimTotal) {
    const valorInicio = formatarMinutos(atual);
    const fimBloco = atual + duracaoMin;
    horarios.push({ value: valorInicio, label: `${valorInicio} - ${formatarMinutos(fimBloco)}` });
    atual = fimBloco;
  }
  return horarios;
};

// Tenta reconhecer um número de celular brasileiro (DDD + número, com ou sem "55" na
// frente, com ou sem parênteses/traço/espaço no meio) e devolve só dígitos, sempre com
// "55" na frente — é o formato que o WhatsApp/Contatos espera pra reconhecer o número.
// Se o texto não bater com nenhum padrão conhecido, devolve só os dígitos como vieram
// (sem inventar DDD nem descartar o contato só por causa de um formato diferente).
export const normalizarTelefoneContato = (bruto) => {
  const digitos = (bruto || '').replace(/\D/g, '');
  if (!digitos) return null;
  if (digitos.startsWith('55') && (digitos.length === 12 || digitos.length === 13)) return digitos;
  if (digitos.length === 10 || digitos.length === 11) return `55${digitos}`;
  return digitos;
};

export const gerarConteudoVcf = (contatos) => contatos.map(c => (
  `BEGIN:VCARD\nVERSION:3.0\nFN:${c.nome}\nTEL;TYPE=CELL:+${c.telefone}\nEND:VCARD`
)).join('\n');

export const baixarArquivoTexto = (conteudo, nomeArquivo, tipo) => {
  const blob = new Blob([conteudo], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export const formatarTelefoneExibicao = (digitos) => {
  if (!digitos) return '';
  let resto = digitos;
  let prefixo = '';
  if (digitos.startsWith('55') && (digitos.length === 12 || digitos.length === 13)) {
    prefixo = '+55 ';
    resto = digitos.slice(2);
  }
  if (resto.length === 10 || resto.length === 11) {
    const ddd = resto.slice(0, 2);
    const numero = resto.slice(2);
    const meio = numero.length === 9 ? numero.slice(0, 5) : numero.slice(0, 4);
    const fim = numero.length === 9 ? numero.slice(5) : numero.slice(4);
    return `${prefixo}(${ddd}) ${meio}-${fim}`;
  }
  return prefixo + resto;
};

export const formatarDataCurta = (iso) => {
  if (!iso) return 'nunca entrou';
  const d = new Date(iso);
  return isNaN(d) ? '—' : d.toLocaleDateString('pt-BR');
};
