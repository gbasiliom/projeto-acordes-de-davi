/** @type {import('tailwindcss').Config} */
// Tailwind dentro do build (antes vinha do CDN https://cdn.tailwindcss.com, que
// NÃO é guardado pelo service worker — sem internet o visual quebrava todo).
// Agora o CSS é gerado na publicação e fica no próprio site, então o app
// instalado abre offline com o visual completo.
export default {
  content: ['./index.html', './App.jsx', './main.jsx', './componentes/**/*.jsx', './hooks/**/*.jsx'],
  theme: {
    extend: {},
  },
  plugins: [],
}
