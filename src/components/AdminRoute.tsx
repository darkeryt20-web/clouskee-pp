import {ReactNode, useCallback, useEffect, useRef, useState} from 'react';
import {Navigate} from 'react-router-dom';
import {useAuth} from '../context/AuthContext';
import {
  setAdminRedirectNotice,
  verifyAdminSessionWithServer,
} from '../utils/adminAuth';
import {LoadingSpinner} from './LoadingSpinner';

interface AdminRouteProps {
  children: ReactNode;
}

const ADMIN_HEARTBEAT_MS = 60_000;
const VISIBILITY_RECHECK_MIN_GAP_MS = 12_500;

export function AdminRoute({children}: AdminRouteProps) {
  const {firebaseUser, activeProfile, setActiveProfile, loading} = useAuth();
  const [status, setStatus] = useState<'checking' | 'authorized' | 'denied'>(
    'checking',
  );

  const heartbeatRef = useRef<number | null>(null);
  const lastCheckAtRef = useRef<number>(0);
  const inFlightCheckRef = useRef<boolean>(false);

  const clearHeartbeat = useCallback(() => {
    if (heartbeatRef.current !== null) {
      window.clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
  }, []);

  const revokeAndRedirect = useCallback(
    (notice: string) => {
      clearHeartbeat();
      setAdminRedirectNotice(notice);
      if (activeProfile && activeProfile.is_admin) {
        setActiveProfile({...activeProfile, is_admin: false});
      }
      setStatus('denied');
    },
    [activeProfile, clearHeartbeat, setActiveProfile],
  );

  const runServerVerify = useCallback(
    async (isInitial: boolean) => {
      if (inFlightCheckRef.current) return;
      inFlightCheckRef.current = true;
      lastCheckAtRef.current = Date.now();
      try {
        const res = await verifyAdminSessionWithServer();
        if (res.authorized) {
          if (isInitial) {
            setStatus('authorized');
          }
          return;
        }
        revokeAndRedirect(
          res.error ||
            'Admin session expired or could not be verified. Redirected safely.',
        );
      } catch {
        revokeAndRedirect(
          'Admin verification check failed. Redirected safely.',
        );
      } finally {
        inFlightCheckRef.current = false;
      }
    },
    [revokeAndRedirect],
  );

  // Initial verification gate on mount / auth resolution
  useEffect(() => {
    if (loading) return;

    if (!firebaseUser && !activeProfile) {
      revokeAndRedirect('Sign in with an administrator account to continue.');
      return;
    }

    let cancelled = false;
    setStatus('checking');

    verifyAdminSessionWithServer()
      .then((res) => {
        if (cancelled) return;
        lastCheckAtRef.current = Date.now();
        if (res.authorized) {
          setStatus('authorized');
        } else {
          revokeAndRedirect(
            res.error || 'Administrator access is not authorized for this account.',
          );
        }
      })
      .catch(() => {
        if (cancelled) return;
        revokeAndRedirect('Administrator verification failed.');
      });

    return () => {
      cancelled = true;
    };
    // Only re-run initial check when auth loading completes or authenticated user identity changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, firebaseUser?.uid, activeProfile?.id]);

  // Strict 60-second heartbeat + visibilitychange instant re-check while Admin Panel is open
  useEffect(() => {
    if (status !== 'authorized') {
      clearHeartbeat();
      return;
    }

    heartbeatRef.current = window.setInterval(() => {
      void runServerVerify(false);
    }, ADMIN_HEARTBEAT_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const elapsed = Date.now() - lastCheckAtRef.current;
      if (elapsed >= VISIBILITY_RECHECK_MIN_GAP_MS) {
        void runServerVerify(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      clearHeartbeat();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [status, clearHeartbeat, runServerVerify]);

  if (loading || status === 'checking') {
    return <LoadingSpinner label="Verifying administrator permissions..." />;
  }

  if (status !== 'authorized') {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
