import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { AuthGate } from './views/AuthGate.js';
import { ModalProvider } from './components/Modal.js';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <ModalProvider>
    <AuthGate>
      <App />
    </AuthGate>
  </ModalProvider>
);
