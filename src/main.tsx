import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app/App';
import { WorkspaceShell } from './app/shell/WorkspaceShell';
import { I18nProvider } from './shared/i18n/I18nProvider';

import './app/styles.css';
import { initializeTheme } from './shared/theme/theme';

initializeTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <WorkspaceShell>
        <App />
      </WorkspaceShell>
    </I18nProvider>
  </StrictMode>,
);
