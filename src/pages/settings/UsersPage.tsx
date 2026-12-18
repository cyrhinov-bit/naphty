import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import type { Profile } from '../../types/database';
import { LoadingState, ErrorState } from '../../components/ui/States';
import { useAuth } from '../../app/providers/AuthProvider';

export default function UsersPage() {
  const { role } = useAuth();
  const [rows, setRows] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    supabase.from('profiles').select('*').order('created_at')
      .then(({ data, error: e }) => {
        if (e) setError(e.message); else setRows((data ?? []) as Profile[]);
        setLoading(false);
      });
  };
  useEffect(load, []);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="card"><div className="card-body">
      <h6>Utilisateurs autorisés (rôles ADMIN / USER)</h6>
      {role !== 'ADMIN' && <div className="alert alert-warning">Lecture seule : seul un ADMIN peut modifier les rôles.</div>}
      <table className="table mb-0">
        <thead><tr><th>Nom</th><th>Rôle</th><th></th></tr></thead>
        <tbody>{rows.map((p) => (
          <tr key={p.id}>
            <td>{p.full_name ?? p.user_id}</td>
            <td>{p.role}</td>
            <td className="text-end">
              {role === 'ADMIN' && (
                <select className="form-select form-select-sm" value={p.role} onChange={(e) => {
                  supabase.from('profiles').update({ role: e.target.value }).eq('id', p.id).then(load);
                }}>
                  <option value="ADMIN">ADMIN</option><option value="USER">USER</option>
                </select>
              )}
            </td>
          </tr>))}
        </tbody>
      </table>
      <p className="small text-muted mt-2">Architecture extensible : permissions fines ajoutables ultérieurement. La sécurité réelle est appliquée par RLS côté Supabase, jamais par le seul masquage des boutons.</p>
    </div></div>
  );
}
