import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// React e Firebase vão em arquivos separados do código do app: quando só o app muda
// numa publicação, o navegador reaproveita os dois do cache e baixa só o pedaço novo.
// O gerador de PDF (jsPDF/html2canvas) já sai do carregamento inicial via import
// dinâmico no App.jsx.
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore']
        }
      }
    }
  }
})
