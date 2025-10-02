/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    // La clave para React: escanea todos los archivos .js, .jsx, .ts, .tsx dentro de la carpeta 'src'
    "./src/**/*.{js,jsx,ts,tsx}",
    "./public/index.html",
  ],
  theme: {
    extend: {},
  },
  plugins: [],
}