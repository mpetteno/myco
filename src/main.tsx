import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app/App';
import { AppProviders } from './app/shell/AppProviders';
import { supabaseAuth } from './features/account/api/authRepository';
import { AuthServiceProvider } from './features/account/components/AuthServiceProvider';
import { I18nProvider } from './shared/i18n/I18nProvider';

import './app/styles.css';
import { initializeTheme } from './shared/theme/theme';

initializeTheme();

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no element with the id root.');

createRoot(root).render(
  <StrictMode>
    <I18nProvider>
      <AuthServiceProvider service={supabaseAuth}>
        <AppProviders>
          <App />
        </AppProviders>
      </AuthServiceProvider>
    </I18nProvider>
  </StrictMode>,
);
