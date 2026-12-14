import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './index.css';

function lockMobileGestures(): void {
  if (typeof document === 'undefined') return;
  const blockEvent = (e: Event) => {
    e.preventDefault();
  };
  document.addEventListener('gesturestart', blockEvent, { passive: false });
  document.addEventListener('gesturechange', blockEvent, { passive: false });
  document.addEventListener('gestureend', blockEvent, { passive: false });
  document.addEventListener(
    'touchstart',
    (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    },
    { passive: false },
  );
}

lockMobileGestures();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
