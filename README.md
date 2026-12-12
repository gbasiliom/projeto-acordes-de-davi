# 🎸 Projeto Acordes de Davi

> *"A Música Transforma Vidas"* — Baseado em 1 Samuel 16:23

Sistema web do **Projeto Acordes de Davi** para gerenciar aulas de música em vários
polos: cadastro e agendamento de alunos, chamada, avaliações, financeiro, recibos e
pagamento via Pix. Funciona offline depois do primeiro acesso com internet (os dados
já carregados ficam no aparelho e a chamada sincroniza quando a internet volta).

## Polos e valores

| Polo | Modelo | Valor |
| --- | --- | --- |
| São Luiz | Individual, quinzena | R$ 50/aula (alguns alunos têm preço combinado no cadastro) |
| Mata Fria / Penha do Côco | Individual | R$ 30/aula, cobrança a cada 5 aulas |
| Chalé | Individual, quinzena | R$ 40/aula |
| Igreja Tabernáculo (Penha do Côco) | Pacote mensal | R$ 600/mês, 4 aulas, 7 alunos — falta, justificada ou não, é cobrada |
| Água Limpa | Pacote mensal | R$ 400/mês, 2 aulas — cobrança de R$ 200 por quinzena, logo após a aula |

As regras de cobrança ficam em `regras.mjs` (com testes em `regras.test.mjs`).

## Estrutura do código

- `App.jsx` — composição da tela: coleções do Firestore (ouvintes em tempo
  real), papel do usuário logado (admin/aluno/igreja), listas derivadas de
  polos/instrumentos e a montagem das abas. O restante foi dividido (sem mudar
  comportamento) nos itens abaixo.
- `hooks/use*.js(x)` — estado e lógica por domínio: `useAutenticacao`,
  `useConfiguracao` (proprietário/materiais/certificados/backup),
  `useHorariosPolos` (turmas/polos/instrumentos/banda), `useVagas`,
  `usePresencasAvaliacoes`, `useAlunos`, `useFinanceiro` (despesas/metas/
  pagamentos/recibos/Pix), `useIgrejas`, `useRelatorios`, `useAcessoPortal`,
  `useContatos` e `usePortal`.
- `componentes/Aba*.jsx` — uma aba por arquivo (Painel, Gerenciar, Pauta,
  Avaliações, Pagamentos, Certificados, Horários, Vagas, Banda, Financeiro,
  Igrejas, Relatórios, Materiais, Configurações, Novo agendamento, logins e
  portais do aluno/igreja); recebem dados e handlers por props.
- `componentes/Cabecalho.jsx`, `ModalEdicaoAluno.jsx`,
  `ModalAdicionarHorario.jsx`, `ModalAvaliacoesAluno.jsx`, `ModalRecibo.jsx` e
  `CardPagamento.jsx` — cabeçalho/navegação, modais e card de pagamento.
- `componentes/VinhetaAbertura.jsx` / `AvisoOffline.jsx` — vinheta e aviso offline.
- `firebase.js` — inicialização do Firebase (Auth + Firestore com cache offline).
- `pdf.js` — carregador do gerador de PDF (baixado só ao gerar um PDF).
- `regras.mjs` / `constantes.mjs` / `utilitarios.mjs` — regras puras, constantes e
  utilitários (formatação, CSV, contatos), com testes em `*.test.mjs`.
- `api/` — funções serverless da Vercel.

## Perfis

- **Administrador** — coordenação: alunos, horários, chamada, financeiro, igrejas.
- **Aluno** — portal com horários, materiais, avaliações e pagamento via Pix.
- **Igreja mantenedora** — portal com os alunos do polo e o pagamento do pacote.

## Tecnologias

React + Vite + Tailwind CSS (no build, para funcionar offline), Firebase
(Auth + Firestore com cache local), funções serverless na Vercel (`api/`),
Mercado Pago (Pix) e Resend (recibo por e-mail).

## Rodando localmente

```bash
npm ci
npm test        # testes das regras de cobrança/calendário e dos utilitários
npm run dev     # desenvolvimento
npm run build   # produção
```

## Publicação

Push na branch `main` publica na Vercel. As regras do Firestore ficam em
`firestore.rules` e precisam ser coladas/publicadas no console do Firebase quando
mudarem. Variáveis de ambiente (Vercel): `FIREBASE_SERVICE_ACCOUNT`,
`MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET`, `RESEND_API_KEY`,
`GEMINI_API_KEY`, `CRON_SECRET`, `EMAIL_BACKUP`. Guias: `PAGAMENTO_PIX_SETUP.md`,
`BACKUP_SETUP.md`, `CONFIGURAR-IA-AVALIACOES.md`.
