// Configuração compartilhada das funções serverless.
// E-mail do administrador (coordenação) — fonte única no back-end. O front-end usa
// ADMIN_EMAIL de regras.mjs e as regras do Firestore têm a função souAdmin(); se o
// e-mail mudar, atualizar esses três lugares.
const ADMIN_EMAIL = 'auladeinstrumentosmusicais2026@gmail.com';

module.exports = { ADMIN_EMAIL };
