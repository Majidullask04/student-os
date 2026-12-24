import React, { useCallback, useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Skeleton } from '../ui/Skeleton';
import { api } from '../../services/api';

export const ProtectedRoute: React.FC = () => {
  const { isAuthenticated, loading, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const checkOnboarding = useCallback(async () => {
    setChecking(true);
    setError(null);
    try {
      const status = await api.isOnboarded();
      setOnboarded(status);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'The workspace could not reach the API.'
      );
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setOnboarded(null);
      setError(null);
      return;
    }
    void checkOnboarding();
  }, [isAuthenticated, checkOnboarding]);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas p-6">
        <div className="w-full max-w-md space-y-3">
          <Skeleton className="mx-auto h-8 w-48" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (error) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas p-6">
        <div className="w-full max-w-md rounded-lg border border-line bg-surface p-5">
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-danger"
              strokeWidth={1.75}
            />
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-ink">
                Workspace unavailable
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">
                {error}
              </p>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2 border-t border-line pt-3">
            <button
              type="button"
              onClick={() => void checkOnboarding()}
              disabled={checking}
              className="btn-primary"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`}
                strokeWidth={1.75}
              />
              Retry
            </button>
            <button
              type="button"
              onClick={async () => {
                await signOut();
                navigate('/login');
              }}
              className="btn-ghost text-ink-muted"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (onboarded === null) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas p-6">
        <div className="w-full max-w-md space-y-3">
          <Skeleton className="mx-auto h-8 w-48" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      </div>
    );
  }

  if (!onboarded && location.pathname !== '/onboarding') {
    return <Navigate to="/onboarding" replace />;
  }

  if (onboarded && location.pathname === '/onboarding') {
    return <Navigate to="/roadmap" replace />;
  }

  return <Outlet context={{ markOnboarded: () => setOnboarded(true) }} />;
};
