// Constantes padrão do Projeto Acordes de Davi (polos, instrumentos, horários e grade
// inicial) — separadas do App.jsx para o arquivo principal ficar menor. São só
// "sementes": depois da primeira publicação, quem manda é o Firestore, pela tela.
import { Guitar, Music, Users } from 'lucide-react';

// Polos padrão — usados só como "semente" pra popular a coleção "polos" do Firestore
// na primeira vez (botão "Restaurar polos padrão" na aba Horários). A partir daí, quem
// manda na lista de polos é o admin, pela tela — não mais o código (igual já funciona
// pra grade de turmas/horários).
export const POLOS_PADRAO = [
  { id: 'saoluiz', nome: 'São Luiz', descricao: 'Aulas quinzenais — Violão às sextas, Bateria aos sábados.' },
  { id: 'matafria', nome: 'Mata Fria / Penha do Côco', descricao: 'Bateria pela manhã e Violão à tarde, conforme a agenda de São Luiz.' },
  { id: 'chale', nome: 'Chalé', descricao: 'Aulas de Violão aos domingos (quinzenal).' },
  // Igreja Tabernáculo, na localidade de Penha do Côco — um polo totalmente separado
  // de "Mata Fria / Penha do Côco" (não tem nada a ver com ele, mesmo os nomes
  // parecendo iguais; "Pé do Coco" era escrita errada, o nome certo é "Penha do Côco").
  { id: 'penhadococo', nome: 'Igreja Tabernáculo (Penha do Côco)', descricao: 'Igreja Tabernáculo — pacote fechado mensal.' },
  // Vem do "Planejamento Financeiro das Aulas de Música por Polo" (Google Docs).
  { id: 'agualimpa', nome: 'Água Limpa', descricao: 'Igreja Assembleia de Deus — pacote fechado mensal.' }
];

// Reduz um texto a só letras/números minúsculos, sem espaço/acento/pontuação
// Lista de tipos de instrumento "padrão" — sempre existem, mesmo que a coleção
// "instrumentos" do Firestore esteja vazia (app recém-publicado). O admin pode
// renomear, remover ou adicionar outros na aba Configurações > Tipos de Instrumento —
// essa lista aqui não precisa ser editada à mão de novo por isso.
export const INSTRUMENTOS_PADRAO = [
  { id: 'violao', nome: 'Turma de Violão', Icone: Guitar },
  { id: 'bateria', nome: 'Turma de Bateria', Icone: Music },
  { id: 'banda', nome: 'Turma de Banda', Icone: Users },
  { id: 'guitarra', nome: 'Turma de Guitarra', Icone: Guitar },
  { id: 'teclado', nome: 'Turma de Teclado', Icone: Music },
  { id: 'baixo', nome: 'Turma de Baixo', Icone: Music }
];

// Funções possíveis de um integrante da Turma de Banda (aba "Banda", admin) — lista
// fixa, editável aqui no código se precisar mudar. Guardada direto no documento do
// POLO (não no cadastro do aluno) porque "polos" é de leitura pública no Firestore —
// assim a lista aparece tanto no Portal do Aluno quanto no Portal da Igreja sem
// precisar de nenhuma regra de segurança nova.
export const FUNCOES_BANDA = ['Vocal', 'Guitarra', 'Baixo', 'Bateria', 'Teclado', 'Backing Vocal', 'Outro'];

// Nome "curto" de um instrumento (sem o "Turma de" na frente) a partir do id salvo no
// cadastro/turma — usado em telas que só precisam mostrar "Violão"/"Bateria"/"Banda",
// e sempre olhando a lista INSTRUMENTOS (nunca um if/else fixo), pra funcionar sozinho
// se um instrumento novo for adicionado no futuro.
export const nomeInstrumento = (id, lista = INSTRUMENTOS_PADRAO) => lista.find(i => i.id === id)?.nome.replace('Turma de ', '') || id || '';


// --- Horários por polo ---
const HORARIOS_SAO_LUIZ = [
  { label: '08:00 - 08:40', value: '08:00' }, { label: '08:40 - 09:20', value: '08:40' },
  { label: '09:20 - 10:00', value: '09:20' }, { label: '10:00 - 10:40', value: '10:00' },
  { label: '10:40 - 11:20', value: '10:40' }, { label: '11:20 - 12:00', value: '11:20' },
  { label: '12:00 - 12:40', value: '12:00' }, { label: '12:40 - 13:20', value: '12:40' }
];
const HORARIOS_MATAFRIA_QUARTA = [
  { label: '07:00 - 07:40', value: '07:00' }, { label: '07:40 - 08:20', value: '07:40' },
  { label: '08:20 - 09:00', value: '08:20' }, { label: '09:00 - 09:40', value: '09:00' },
  { label: '09:40 - 10:20', value: '09:40' }, { label: '10:20 - 11:00', value: '10:20' },
  { label: '11:00 - 11:40', value: '11:00' }
];
const HORARIOS_MATAFRIA_SABADO_MANHA = [
  { label: '08:00 - 08:40', value: '08:00' }, { label: '08:40 - 09:20', value: '08:40' },
  { label: '09:20 - 10:00', value: '09:20' }, { label: '10:00 - 10:40', value: '10:00' },
  { label: '10:40 - 11:20', value: '10:40' }, { label: '11:20 - 12:00', value: '11:20' }
];
const HORARIOS_MATAFRIA_SABADO_TARDE_A = [
  { label: '14:00 - 14:40', value: '14:00' }, { label: '14:40 - 15:20', value: '14:40' },
  { label: '15:20 - 16:00', value: '15:20' }, { label: '16:00 - 16:40', value: '16:00' }
];
const HORARIOS_MATAFRIA_SABADO_TARDE_B = [
  { label: '13:00 - 13:40', value: '13:00' }, { label: '13:40 - 14:20', value: '13:40' },
  { label: '14:20 - 15:00', value: '14:20' }, { label: '15:00 - 15:40', value: '15:00' },
  { label: '15:40 - 16:20', value: '15:40' }, { label: '16:20 - 17:00', value: '16:20' }
];
const HORARIOS_CHALE = [
  { label: '11:00 - 11:40', value: '11:00' }, { label: '11:40 - 12:20', value: '11:40' },
  { label: '12:55 - 13:35', value: '12:55' }, { label: '13:35 - 14:15', value: '13:35' },
  { label: '14:15 - 14:55', value: '14:15' }
];

// Grade padrão inicial — usada só como "semente" pra popular a coleção "turmas" do
// Firestore na primeira vez (botão "Restaurar grade padrão" na aba Horários). A partir
// daí, quem manda na grade de horários é o admin, pela tela — não mais o código.
export const GRADE_PADRAO = [
  { local: 'saoluiz', instrumento: 'violao', dia: 'Sexta (Quinzenal)', horarios: HORARIOS_SAO_LUIZ },
  { local: 'saoluiz', instrumento: 'bateria', dia: 'Sábado (Quinzenal - Semana A)', horarios: HORARIOS_SAO_LUIZ },
  { local: 'matafria', instrumento: 'bateria', dia: 'Quarta-feira', horarios: HORARIOS_MATAFRIA_QUARTA },
  { local: 'matafria', instrumento: 'bateria', dia: 'Sábado (Quinzenal - Semana B)', horarios: HORARIOS_MATAFRIA_SABADO_MANHA },
  { local: 'matafria', instrumento: 'violao', dia: 'Sábado (Tarde - Semana A)', horarios: HORARIOS_MATAFRIA_SABADO_TARDE_A },
  { local: 'matafria', instrumento: 'violao', dia: 'Sábado (Tarde - Semana B)', horarios: HORARIOS_MATAFRIA_SABADO_TARDE_B },
  { local: 'chale', instrumento: 'violao', dia: 'Domingo (Quinzenal)', horarios: HORARIOS_CHALE }
];
