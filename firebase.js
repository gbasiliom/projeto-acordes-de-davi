// Inicialização do Firebase (Auth + Firestore) — separada do App.jsx na divisão
// do arquivo, sem mudar comportamento: mesmo projeto, mesmo cache offline e
// mesma persistência de login de antes.
import { initializeApp } from 'firebase/app';
import { getAuth, setPersistence, browserLocalPersistence } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyDmT6qtTaCYAmYpCiZWQMPavmGE9wSmqlo",
  authDomain: "acordes-de-davi.firebaseapp.com",
  projectId: "acordes-de-davi",
  storageBucket: "acordes-de-davi.firebasestorage.app",
  messagingSenderId: "226243463669",
  appId: "1:226243463669:web:6a9ac7d10dd5f25f48f8bc",
  measurementId: "G-2XMXYQGRT7"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Firestore com cache offline: guarda no próprio aparelho os dados que já foram
// carregados (turmas, alunos, pagamentos etc.) e permite continuar USANDO o app sem
// internet — tanto pra ver o que já tinha carregado quanto pra fazer ações (como marcar
// presença numa aula). Toda ação feita offline fica guardada localmente e é enviada pro
// banco de dados automaticamente assim que a internet voltar, sem precisar refazer nada.
// "persistentMultipleTabManager" evita erro quando a pessoa abre o sistema em mais de
// uma aba/janela ao mesmo tempo no mesmo aparelho.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});

// Login guardado no aparelho (em vez de só "por sessão") — precisa ficar logado sem
// precisar de internet pra entrar de novo, já que tanto o professor quanto os alunos usam
// o app em lugares sem acesso à internet. Com isso, uma vez que a pessoa loga (isso ainda
// precisa de internet na primeira vez), o app continua reconhecendo o login mesmo depois
// de fechado/reaberto, com ou sem internet.
// Importante: como o login agora NÃO fecha sozinho, em um aparelho/computador usado por
// várias pessoas diferentes (admin, professor, alunos) é preciso clicar em "Sair da Conta"
// antes de entregar o aparelho pra outra pessoa usar — senão ela continua vendo a conta
// de quem usou por último.
setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.error('Erro ao configurar a persistência do login:', err);
});
