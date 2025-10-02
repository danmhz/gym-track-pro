import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';

// 🚨 LÍNEA CORREGIDA: Importa el archivo generado desde el mismo directorio 'src'
import './output.css'; 

// Selecciona el contenedor DOM
const container = document.getElementById('root');
const root = createRoot(container);

// Renderiza el componente App
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);