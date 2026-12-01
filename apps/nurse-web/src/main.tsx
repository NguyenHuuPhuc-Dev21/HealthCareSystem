import React from 'react';
import ReactDOM from 'react-dom/client';
import { AppRoutes } from './routes';
import { applySavedPreferences } from './lib/preferences';
import './styles/elder-friendly.css';

applySavedPreferences();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppRoutes />
  </React.StrictMode>
);

