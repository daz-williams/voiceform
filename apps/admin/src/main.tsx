import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { AuthGate } from './views/AuthGate.js';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <AuthGate>
    <App />
  </AuthGate>
);
