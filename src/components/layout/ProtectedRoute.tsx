import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../app/providers/AuthProvider';

export default function ProtectedRoute() {
  const { session, loading, configured } = useAuth();
  const location = useLocation();
  if (loading) return <div className="logic-state">Chargement…</div>;
  // Sans Supabase configuré : laisser passer en mode démo vide (données à 0).
  if (!configured) return <Outlet />;
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}
