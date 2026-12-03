import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './context/AuthContext';
import AuthGate from './components/AuthGate';
import ResetPasswordPage from './pages/ResetPasswordPage';
import './index.css';

function Root() {
  const isResetRoute = window.location.pathname.endsWith('/reset-password');
  return (
    <React.StrictMode>
      <AuthProvider>
        {isResetRoute ? (
          <ResetPasswordPage />
        ) : (
          <AuthGate>
            <App />
          </AuthGate>
        )}
      </AuthProvider>
    </React.StrictMode>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(<Root />);
