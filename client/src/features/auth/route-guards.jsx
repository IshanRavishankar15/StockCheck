import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './auth-context.jsx';
import { LoadingScreen } from '../../components/ui/loading-screen.jsx';

function AuthLoadError({ retry }) {
  return (
    <main className="auth-check-error" role="alert">
      <div className="brand-lockup"><span className="brand-icon">SC</span><span>StockCheck</span></div>
      <h1>We couldn’t check your session</h1>
      <p>{retry?.message ?? 'StockCheck is temporarily unavailable.'}</p>
      <button className="button button-primary" onClick={() => window.location.reload()}>Try again</button>
    </main>
  );
}

export function ProtectedRoute({ children }) {
  const { user, isLoading, loadError } = useAuth();
  const location = useLocation();
  if (isLoading) return <LoadingScreen label="Checking your session" />;
  if (loadError) return <AuthLoadError retry={loadError} />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return children;
}

export function PublicOnlyRoute({ children }) {
  const { user, isLoading, loadError } = useAuth();
  const location = useLocation();
  if (isLoading) return <LoadingScreen label="Checking your session" />;
  if (loadError) return <AuthLoadError retry={loadError} />;
  if (user && !location.state?.from) return <Navigate to="/dashboard" replace />;
  return children;
}
