import React from 'react';
import ReactDOM from 'react-dom/client';
import { AppRoutes } from './routes';
import { applySavedPreferences } from './lib/preferences';
import { endSessionIfAllTabsWereClosed } from './lib/tab-session';
import './styles/elder-friendly.css';

applySavedPreferences();

// Đóng hết tab → lần mở sau phải đăng nhập lại (lib/tab-session.ts)
void endSessionIfAllTabsWereClosed().then(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <AppRoutes />
    </React.StrictMode>
  );
});

