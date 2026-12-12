import React, { useState, useEffect, useRef } from 'react';

// Vinheta de abertura (logo animado) extraída do App.jsx sem mudar comportamento:
// estado, efeitos e JSX eram usados só por ela.
export default function VinhetaAbertura() {
  // Vinheta de abertura (logo animado) — aparece por cima de tudo, antes de qualquer
  // tela (login, cadastro, portal), mas só UMA VEZ POR DIA por aparelho/navegador —
  // guarda a data em que apareceu no localStorage (só existe nesse navegador, não
  // sincroniza entre aparelhos) e, se já mostrou hoje, pula direto pro site.
  const [mostrarVinheta, setMostrarVinheta] = useState(() => {
    try {
      const hoje = new Date().toDateString();
      return localStorage.getItem('vinhetaVistaEm') !== hoje;
    } catch (err) {
      return true; // não deu pra checar (ex.: navegador bloqueando localStorage) — mostra normalmente
    }
  });
  const [somVinhetaAtivado, setSomVinhetaAtivado] = useState(false);
  const videoVinhetaRef = useRef(null);

  // Marca "já mostrou hoje" no momento em que decide mostrar — mesmo que a pessoa
  // pule (clique em "Pular") antes do vídeo acabar, já contou como "viu hoje".
  useEffect(() => {
    if (!mostrarVinheta) return;
    try { localStorage.setItem('vinhetaVistaEm', new Date().toDateString()); } catch (err) { /* localStorage bloqueado — sem problema, só volta a mostrar toda vez */ }
  }, []);

  // Tenta tocar COM som direto, sem esperar clique — funciona sozinho em boa parte
  // dos navegadores/situações (o Chrome, por exemplo, libera autoplay com som pra
  // quem já assistiu vídeo com som nesse site antes). Isso NÃO é algo que o código
  // decide: é uma política de segurança do próprio navegador contra vídeo/anúncio
  // abrindo com som sem a pessoa pedir — o que der pra fazer daqui é tentar primeiro
  // com som e, só se o navegador recusar (a Promise de video.play() é rejeitada),
  // cair pro mudo automaticamente com o botão "Ativar som" à mostra (e um toque em
  // qualquer parte do vídeo também ativa o som, já que um clique da pessoa sempre é
  // permitido).
  useEffect(() => {
    if (!mostrarVinheta) return;
    const video = videoVinhetaRef.current;
    if (!video) return;
    video.muted = false;
    const tentativa = video.play();
    if (tentativa && typeof tentativa.then === 'function') {
      tentativa
        .then(() => setSomVinhetaAtivado(true))
        .catch(() => {
          video.muted = true;
          setSomVinhetaAtivado(false);
          video.play().catch(() => {});
        });
    }
  }, [mostrarVinheta]);

  if (!mostrarVinheta) return null;
  return (
    <div className="fixed inset-0 z-[9999] bg-black flex items-center justify-center">
        <video
          ref={videoVinhetaRef}
          src="/vinheta-logo.mp4"
          playsInline
          onEnded={() => setMostrarVinheta(false)}
          onClick={() => {
            // Tocar em qualquer parte do vídeo também ativa o som — um clique
            // direto da pessoa sempre é permitido pelo navegador, mesmo quando
            // o autoplay com som (tentado sozinho no useEffect) foi bloqueado.
            if (videoVinhetaRef.current && videoVinhetaRef.current.muted) {
              videoVinhetaRef.current.muted = false;
              setSomVinhetaAtivado(true);
            }
          }}
          className="w-full h-full object-contain"
        />
        <button
          type="button"
          onClick={() => setMostrarVinheta(false)}
          className="absolute top-4 right-4 sm:top-6 sm:right-6 bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold px-3 py-1.5 rounded-full border border-white/30 transition backdrop-blur-sm"
        >
          Pular ›
        </button>
        {!somVinhetaAtivado && (
          <button
            type="button"
            onClick={() => {
              if (videoVinhetaRef.current) {
                videoVinhetaRef.current.muted = false;
              }
              setSomVinhetaAtivado(true);
            }}
            className="absolute bottom-4 right-4 sm:bottom-6 sm:right-6 bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold px-3 py-1.5 rounded-full border border-white/30 transition backdrop-blur-sm animate-pulse"
          >
            🔇 Ativar som
          </button>
        )}
    </div>
  );
}
