import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getSupplier, saveSupplier } from '../../services/suppliers';
import { ErrorState } from '../../components/ui/States';

export default function SupplierForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [f, setF] = useState({ name: '', contact_name: '', phone: '', whatsapp: '', email: '', address: '', city: '', country: '', tax_id: '', notes: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    getSupplier(id).then(({ supplier: s }) => setF({
      name: s.name, contact_name: s.contact_name ?? '', phone: s.phone ?? '', whatsapp: s.whatsapp ?? '',
      email: s.email ?? '', address: s.address ?? '', city: s.city ?? '', country: s.country ?? '',
      tax_id: s.tax_id ?? '', notes: s.notes ?? '',
    })).catch((e: Error) => setError(e.message));
  }, [id]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  return (
    <form className="card" onSubmit={(e) => {
      e.preventDefault();
      if (!f.name.trim()) { setError('Nom obligatoire.'); return; }
      setBusy(true);
      const payload = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v === '' ? null : v]));
      saveSupplier(payload as { name: string }, id).then(() => navigate('/suppliers')).catch((er: Error) => { setError(er.message); setBusy(false); });
    }}>
      <div className="card-body row g-3">
        {error && <div className="col-12"><ErrorState message={error} /></div>}
        <div className="col-md-6"><label className="form-label">Nom / raison sociale *</label><input className="form-control" value={f.name} onChange={set('name')} required /></div>
        <div className="col-md-6"><label className="form-label">Contact</label><input className="form-control" value={f.contact_name} onChange={set('contact_name')} /></div>
        <div className="col-md-4"><label className="form-label">Téléphone</label><input className="form-control" value={f.phone} onChange={set('phone')} /></div>
        <div className="col-md-4"><label className="form-label">WhatsApp</label><input className="form-control" value={f.whatsapp} onChange={set('whatsapp')} /></div>
        <div className="col-md-4"><label className="form-label">Email</label><input className="form-control" type="email" value={f.email} onChange={set('email')} /></div>
        <div className="col-md-6"><label className="form-label">Adresse</label><input className="form-control" value={f.address} onChange={set('address')} /></div>
        <div className="col-md-3"><label className="form-label">Ville</label><input className="form-control" value={f.city} onChange={set('city')} /></div>
        <div className="col-md-3"><label className="form-label">Pays</label><input className="form-control" value={f.country} onChange={set('country')} /></div>
        <div className="col-md-6"><label className="form-label">N° fiscal (facultatif)</label><input className="form-control" value={f.tax_id} onChange={set('tax_id')} /></div>
        <div className="col-12"><label className="form-label">Notes</label><textarea className="form-control" value={f.notes} onChange={set('notes')} /></div>
        <div className="col-12"><button className="btn btn-primary" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button></div>
      </div>
    </form>
  );
}
