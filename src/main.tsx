import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { ensureDefaults } from './db/local';
import { startAutoSync } from './db/sync';
import './styles.css';

registerSW({ immediate: true });

// Tarayıcının yer açmak için verileri silmesini engelle (kalıcı depolama iste)
navigator.storage?.persist?.().catch(() => {});

ensureDefaults().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <HashRouter>
        <App />
      </HashRouter>
    </StrictMode>,
  );
  startAutoSync();
});
