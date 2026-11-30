import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { WorkflowProvider } from './state/WorkflowContext';
import { ScanSessionProvider } from './state/ScanSession';
import { resetMock } from './api/mock';
import App from './App';
import '@fontsource/fraunces/700.css';
import '@fontsource/archivo/400.css';
import '@fontsource/archivo/600.css';
import '@fontsource/archivo/700.css';
import './index.css';

// Dev helper: type resetMock() in the browser console to clear fake data.
if (import.meta.env.DEV) Object.assign(window, { resetMock });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <WorkflowProvider>
        <ScanSessionProvider>
          <App />
        </ScanSessionProvider>
      </WorkflowProvider>
    </BrowserRouter>
  </StrictMode>,
);
