import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './i18n';
import App from './App';
import './design/global.css';
import { applyThemeMode, storedThemeMode } from './design/themes';

// Dernier thème connu, appliqué avant le premier rendu (pas de flash clair).
applyThemeMode(storedThemeMode());

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
