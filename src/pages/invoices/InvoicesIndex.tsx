import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { availableYears } from '../../services/invoices';
import { LoadingState, ErrorState, EmptyState } from '../../components/ui/States';

export default function InvoicesIndex() {
  const [years, setYears] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    availableYears().then(setYears).catch((e: Error) => setError(e.message)).finally(() => setLoading(false));
  }, []);
  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} />;
  return (
    <div>
      <div className="logic-toolbar">
        <span className="text-muted">Organisation : ANNÉE → MOIS (factures indépendantes des devis)</span>
        <Link className="btn btn-primary" to="/invoices/new">+ Nouvelle facture (sans devis)</Link>
      </div>
      {years.length === 0 ? <EmptyState message="Aucune facture." /> : (
        <div className="row g-3">
          {years.map((y) => (
            <div key={y} className="col-md-3">
              <Link to={`/invoices/year/${y}`} className="card logic-year-card"><div className="card-body text-center"><h3>{y}</h3><small>Voir les 12 mois →</small></div></Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
