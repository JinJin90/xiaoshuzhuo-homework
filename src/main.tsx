import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';

import App from './app/App';
import './styles/global.css';

const root = document.getElementById('root');

if (!root) {
  throw new Error('未找到应用挂载节点');
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

registerSW({
  immediate: true,
});

