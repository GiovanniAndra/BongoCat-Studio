import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/tokens.css';
import './styles/studio.css';
import { MascotApp } from './MascotApp';

ReactDOM.createRoot(document.getElementById('mascot-root')!).render(
  <React.StrictMode>
    <MascotApp />
  </React.StrictMode>
);
