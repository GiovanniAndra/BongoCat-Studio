import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/tokens.css';
import './styles/studio.css';
import { MascotApp } from './MascotApp';

const root = document.getElementById('mascot-root');
if (!root) {
  throw new Error('The mascot overlay root element is missing.');
}

console.info('[overlay] Frontend entry loaded');
ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <MascotApp />
  </React.StrictMode>
);
