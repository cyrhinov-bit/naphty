import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listServices, setServiceActive, deleteService, serviceCategories } from '../../services/servicesCatalog';
import SearchBar, { FilterBar } from '../../components/ui/SearchBar';
import DataTable from '../../components/tables/DataTable';
import { LoadingState, ErrorState, EmptyState } from '../../components/ui/States';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatCurrency } from '../../utils/format';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

export default function ServicesList() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listServices>>>([]);
  const [cats, setCats] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const load = () => {
    setLoading(true); setError(null);
    listServices({ search: q, category: cat || undefined }).then(setRows).catch((e: Error) => setError(e.message)).finally(() => setLoading(false));
  };
  useEffect(() => { load(); serviceCategories().then(setCats).catch(() => {}); }, []);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); });

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div>
      <div className="d-flex gap-2 mb-3 flex-wrap align-items-end">
        <div className="flex-grow-1"><SearchBar value={q} onChange={setQ} placeholder="Code, nom…" /></div>
        <FilterBar>
          <select className="form-select" value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">Toutes catégories</option>{cats.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <button className="btn btn-outline-secondary" onClick={load}>Filtrer</button>
          <Link className="btn btn-primary" to="/services/new">+ Prestation</Link>
        </FilterBar>
      </div>
      {rows.length === 0 ? <EmptyState message="Zéro prestation. Créez votre catalogue (aucune donnée de production pré-remplie)." /> : (
        <DataTable head={<><th>Code</th><th>Nom</th><th>Catégorie</th><th>Unité</th><th>PU</th><th>Statut</th><th></th></>}>
          {rows.map((s) => (
            <tr key={s.id}>
              <td><Link to={`/services/${s.id}`}>{s.code}</Link></td>
              <td>{s.name}</td><td>{s.category ?? '—'}</td><td>{s.unit}</td>
              <td>{formatCurrency(s.unit_price)}</td>
              <td><StatusBadge status={s.is_active ? 'actif' : 'inactif'} /></td>
              <td className="text-end">
                <button className="btn btn-sm btn-outline-secondary me-1" onClick={() => setServiceActive(s.id, !s.is_active).then(load).catch((e: Error) => setError(e.message))}>
                  {s.is_active ? 'Désactiver' : 'Activer'}
                </button>
                <button className="btn btn-sm btn-outline-danger" onClick={() => setConfirm(s.id)}>Supprimer</button>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      {confirm && (
        <ConfirmDialog
          message="Supprimer cette prestation ? Les anciens devis conservent leur instantané tarifaire (service_id mis à NULL)."
          onCancel={() => setConfirm(null)}
          onConfirm={() => deleteService(confirm).then(() => { setConfirm(null); load(); }).catch((e: Error) => setError(e.message))}
        />
      )}
    </div>
  );
}
