import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listSuppliers, deleteSupplier } from '../../services/suppliers';
import SearchBar from '../../components/ui/SearchBar';
import DataTable from '../../components/tables/DataTable';
import { LoadingState, ErrorState, EmptyState } from '../../components/ui/States';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

export default function SuppliersList() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listSuppliers>>>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const load = () => {
    setLoading(true); setError(null);
    listSuppliers(q).then(setRows).catch((e: Error) => setError(e.message)).finally(() => setLoading(false));
  };
  useEffect(load, []);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); });

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div>
      <div className="d-flex gap-2 mb-3 flex-wrap">
        <div className="flex-grow-1"><SearchBar value={q} onChange={setQ} placeholder="Nom, téléphone, email…" /></div>
        <button className="btn btn-outline-secondary" onClick={load}>Rechercher</button>
        <Link className="btn btn-primary" to="/suppliers/new">+ Fournisseur</Link>
      </div>
      {rows.length === 0 ? <EmptyState message="Zéro fournisseur. Créez votre premier fournisseur." /> : (
        <DataTable head={<><th>Nom</th><th>Contact</th><th>Téléphone</th><th>Email</th><th></th></>}>
          {rows.map((s) => (
            <tr key={s.id}>
              <td><Link to={`/suppliers/${s.id}`}>{s.name}</Link></td>
              <td>{s.contact_name ?? '—'}</td><td>{s.phone ?? '—'}</td><td>{s.email ?? '—'}</td>
              <td className="text-end">
                <Link className="btn btn-sm btn-outline-secondary me-1" to={`/suppliers/${s.id}/edit`}>Modifier</Link>
                <button className="btn btn-sm btn-outline-danger" onClick={() => setConfirm(s.id)}>Archiver</button>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      {confirm && (
        <ConfirmDialog
          message="Archiver ce fournisseur ? Les factures historiques sont conservées (suppression refusée si des factures existent)."
          confirmLabel="Archiver"
          onCancel={() => setConfirm(null)}
          onConfirm={() => deleteSupplier(confirm).then(() => { setConfirm(null); load(); }).catch((e: Error) => setError(e.message))}
        />
      )}
    </div>
  );
}
