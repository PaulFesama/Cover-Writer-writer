import { createRoot } from 'react-dom/client';

import App from './App';
import { ErrorBoundary } from '@/components/error-boundary';

import './index.css';

createRoot(document.getElementById('root')!, {
  // Do not log errors that could contain document or personal input.
  onCaughtError: () => {},
  onUncaughtError: () => {},
}).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
