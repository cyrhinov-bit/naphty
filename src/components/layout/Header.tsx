import { useAuth } from '../../app/providers/AuthProvider';

export default function Header({ title, subtitle }: { title: string; subtitle?: string }) {
  const { session, role, configured } = useAuth();
  return (
    <header className="logic-header">
      <div>
        <h1 className="logic-title">{title}</h1>
        {subtitle && <p className="logic-subtitle">{subtitle}</p>}
      </div>
      <div className="logic-userbox">
        {!configured && <span className="badge text-bg-warning">Mode déconnecté (.env manquant)</span>}
        {session && (
          <>
            <span className="logic-useremail">{session.user.email}</span>
            {role && <span className="badge text-bg-secondary">{role}</span>}
          </>
        )}
      </div>
    </header>
  );
}
