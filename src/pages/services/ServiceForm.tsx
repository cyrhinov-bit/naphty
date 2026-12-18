import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getService, saveService } from '../../services/servicesCatalog';
import { SERVICE_UNITS } from '../../types/database';
import { ErrorState } from '../../components/ui/States';

export default function ServiceForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [f, setF] = useState({ code: '', name: '', category: '', description: '', unit: 'forfait', unit_price: 0, tax_rate: 0, is_active: true });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id || id === 'new') return;
    getService(id).then((s) => setF({
      code: s.code, name: s.name, category: s.category ?? '', description: s.description ?? '',
      unit: s.unit, unit_price: Number(s.unit_price), tax_rate: Number(s.tax_rate), is_active: s.is_active,
    })).catch((e: Error) => setError(e.message));
  }, [id]);

  return (
    <form className="card" onSubmit={(e) => {
      e.preventDefault();
      if (!f.code.trim() || !f.name.trim()) { setError('Code et nom obligatoires (code unique).'); return; }
      if (f.unit_price < 0) { setError('Prix invalide.'); return; }
      setBusy(true);
      const payload = { ...f, category: f.category || null, description: f.description || null };
      saveService(payload, id && id !== 'new' ? id : undefined).then(() => navigate('/services')).catch((er: Error) => { setError(er.message); setBusy(false); });
    }}>
      <div className="card-body row g-3">
        {error && <div className="col-12"><ErrorState message={error} /></div>}
        <div className="col-md-3"><label className="form-label">Code unique *</label><input className="form-control" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} required /></div>
        <div className="col-md-5"><label className="form-label">Nom *</label><input className="form-control" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></div>
        <div className="col-md-4"><label className="form-label">Catégorie</label><input className="form-control" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="développement, maintenance, réseau…" /></div>
        <div className="col-12"><label className="form-label">Description</label><textarea className="form-control" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
        <div className="col-md-3"><label className="form-label">Unité</label>
          <select className="form-select" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}>
            {SERVICE_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
          </select></div>
        <div className="col-md-3"><label className="form-label">Prix unitaire</label><input className="form-control" type="number" min={0} step="0.01" value={f.unit_price} onChange={(e) => setF({ ...f, unit_price: Number(e.target.value) })} /></div>
        <div className="col-md-3"><label className="form-label">TVA %</label><input className="form-control" type="number" min={0} step="0.01" value={f.tax_rate} onChange={(e) => setF({ ...f, tax_rate: Number(e.target.value) })} /></div>
        <div className="col-md-3 d-flex align-items-end"><div className="form-check"><input className="form-check-input" type="checkbox" checked={f.is_active} onChange={(e) => setF({ ...f, is_active: e.target.checked })} /><label className="form-check-label">Active</label></div></div>
        <div className="col-12"><button className="btn btn-primary" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button></div>
      </div>
    </form>
  );
}
