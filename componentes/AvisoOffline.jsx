import React, { useState, useEffect } from 'react';

// Aviso de "sem internet" — aparece em cima de tudo quando o aparelho perde conexão,
// pra deixar claro pra quem não é técnico (professor, aluno) que os dados na tela podem
// estar desatualizados e que qualquer ação feita agora (ex.: marcar presença) vai ficar
// guardada no aparelho e enviada pro sistema automaticamente quando a internet voltar.
// Extraído do App.jsx sem mudar comportamento (estado e efeito eram só deste aviso).
export default function AvisoOffline() {
  const [estaOnline, setEstaOnline] = useState(() => (
    typeof navigator === 'undefined' || typeof navigator.onLine !== 'boolean' ? true : navigator.onLine
  ));
  useEffect(() => {
    const marcarOnline = () => setEstaOnline(true);
    const marcarOffline = () => setEstaOnline(false);
    window.addEventListener('online', marcarOnline);
    window.addEventListener('offline', marcarOffline);
    return () => {
      window.removeEventListener('online', marcarOnline);
      window.removeEventListener('offline', marcarOffline);
    };
  }, []);

  if (estaOnline) return null;
  return (
    <div className="fixed top-0 left-0 right-0 z-[9998] bg-amber-500 text-white text-center text-xs sm:text-sm font-semibold py-1.5 px-3 shadow-md">
      Sem internet no momento — você continua vendo os dados já carregados e qualquer ação (como marcar presença) fica guardada e é enviada automaticamente quando a internet voltar.
    </div>
  );
}
