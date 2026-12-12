import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { useStore } from './store';

// Debugging in dev: window.__store.getState()
if (import.meta.env.DEV) (window as unknown as { __store: typeof useStore }).__store = useStore;

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

// No zoom on double-tap or pinch: taps come fast between two sets.
const block = (e: Event) => e.preventDefault();
window.addEventListener('dblclick', block, { passive: false });
window.addEventListener('gesturestart', block, { passive: false });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
