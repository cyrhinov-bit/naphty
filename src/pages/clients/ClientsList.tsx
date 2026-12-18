import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listClients, deleteClient } from '../../services/clients';
import type { Client } from '../../types/database';
import { LoadingState, ErrorState, EmptyState } from '../../components/ui/States';

export default function ClientsList() {
  const [rows, setRows] = useState<Client[]>([]);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    listClients(search, type)
      .then(setRows)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);
  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, type]);

  return (
    <div>
      <div className="logic-toolbar">
        <input className="form-control logic-search" placeholder="Rechercher nom, entreprise, téléphone, email…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="form-select logic-filter" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Tous types</option>
          <option value="particulier">Particulier</option>
          <option value="entreprise">Entreprise</option>
        </select>
        <Link className="btn btn-primary" to="/clients/new">+ Nouveau client</Link>
      </div>
      {loading ? <LoadingState /> : error ? <ErrorState message={error} onRetry={load} /> : rows.length === 0 ? (
        <EmptyState message="Aucun client. La production démarre à 0 client." />
      ) : (
        <div className="table-responsive card"><table className="table table-hover mb-0">
          <thead><tr><th>Nom</th><th>Entreprise</th><th>Téléphone</th><th>Email</th><th>Ville</th><th></th></tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id}>
                <td><Link to={`/clients/${c.id}`}>{c.name}</Link></td>
                <td>{c.company_name ?? '—'}</td>
                <td>{c.phone ?? '—'}</td>
                <td>{c.email ?? '—'}</td>
                <td>{c.city ?? '—'}</td>
                <td className="text-end">
                  <Link className="btn btn-sm btn-outline-primary me-1" to={`/clients/${c.id}`}>Voir</Link>
                  <button className="btn btn-sm btn-outline-danger" onClick={() => {
                    if (confirm(`Supprimer ${c.name} ?`)) void deleteClient(c.id).then(load);
                  }}>Suppr.</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
    </div>
  );
}
