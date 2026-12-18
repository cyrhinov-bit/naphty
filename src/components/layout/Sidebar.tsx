import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../app/providers/AuthProvider';

// Sidebar finale §5 : 8 entrées simples et cohérentes.
const MENU = [
  { to: '/dashboard', icon: '◧', label: 'Tableau de bord' },
  { to: '/clients', icon: '👥', label: 'Clients' },
  { to: '/quotes', icon: '📝', label: 'Devis' },
  { to: '/client-invoices', icon: '🧾', label: 'Factures clients' },
  { to: '/suppliers', icon: '🏭', label: 'Fournisseurs' },
  { to: '/supplier-invoices', icon: '📥', label: 'Factures fournisseurs' },
  { to: '/services', icon: '🛠', label: 'Prestations' },
  { to: '/documents', icon: '📁', label: 'Documents' },
  { to: '/settings', icon: '⚙', label: 'Paramètres' },
];

export default function Sidebar() {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  return (
    <aside className="logic-sidebar">
      <div className="logic-brand">Naphty Service</div>
      <nav>
        {MENU.map((m) => (
          <NavLink
            key={m.to}
            to={m.to}
            className={({ isActive }) => `logic-navlink${isActive ? ' active' : ''}`}
          >
            <span className="logic-navicon">{m.icon}</span>
            <span>{m.label}</span>
          </NavLink>
        ))}
      </nav>
      <button
        className="btn btn-sm btn-outline-light logic-logout"
        onClick={() => {
          void signOut().then(() => navigate('/login'));
        }}
      >
        Déconnexion
      </button>
    </aside>
  );
}
