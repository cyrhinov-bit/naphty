import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../app/providers/AuthProvider';

export default function Login() {
  const { signIn, configured } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const location = useLocation() as { state?: { from?: string } };

  return (
    <div className="logic-login-wrap">
      <form
        className="card logic-login-card"
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          void signIn(email, password).then((r: { error: string | null }) => {
            setBusy(false);
            if (r.error) setError(r.error);
            else navigate(location.state?.from ?? '/dashboard', { replace: true });
          });
        }}
      >
        <div className="card-body">
          <h2>Naphty Service</h2>
          <p className="text-muted">Connexion CRM</p>
          {!configured && (
            <div className="alert alert-warning">
              Supabase non configuré — renseignez <code>.env</code> (voir <code>.env.example</code>).
            </div>
          )}
          {error && <div className="alert alert-danger">{error}</div>}
          <label className="form-label">Email</label>
          <input className="form-control mb-2" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <label className="form-label">Mot de passe</label>
          <input className="form-control mb-3" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="btn btn-primary w-100" disabled={busy}>
            {busy ? 'Connexion…' : 'Se connecter'}
          </button>
        </div>
      </form>
    </div>
  );
}
