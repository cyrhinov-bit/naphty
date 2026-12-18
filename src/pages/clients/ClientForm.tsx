import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getClient, saveClient } from '../../services/clients';
import { LoadingState, ErrorState } from '../../components/ui/States';

export default function ClientForm() {
  const { id } = useParams();
  const isEdit = Boolean(id && id !== 'new');
  const navigate = useNavigate();
  const [loading, setLoading] = useState(isEdit);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    type: 'entreprise', name: '', company_name: '', contact_name: '',
    phone: '', whatsapp: '', email: '', address: '', city: '', country: '', notes: '',
  });
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    if (!isEdit || !id) return;
    getClient(id).then((c) => {
      if (c) setForm({
        type: c.type, name: c.name, company_name: c.company_name ?? '', contact_name: c.contact_name ?? '',
        phone: c.phone ?? '', whatsapp: c.whatsapp ?? '', email: c.email ?? '', address: c.address ?? '',
        city: c.city ?? '', country: c.country ?? '', notes: c.notes ?? '',
      });
      setLoading(false);
    }).catch((e: Error) => { setError(e.message); setLoading(false); });
  }, [id, isEdit]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} />;

  return (
    <form className="card" onSubmit={(e) => {
      e.preventDefault();
      if (!form.name.trim()) { setError('Le nom est obligatoire.'); return; }
      const payload = {
        type: form.type as 'particulier' | 'entreprise',
        name: form.name.trim(),
        company_name: form.company_name || null,
        contact_name: form.contact_name || null,
        phone: form.phone || null, whatsapp: form.whatsapp || null, email: form.email || null,
        address: form.address || null, city: form.city || null, country: form.country || null,
        notes: form.notes || null,
      };
      saveClient(payload, isEdit ? id : undefined)
        .then(() => navigate('/clients'))
        .catch((er: Error) => setError(er.message));
    }}>
      <div className="card-body row g-3">
        {error && <div className="alert alert-danger">{error}</div>}
        <div className="col-md-4"><label className="form-label">Type</label>
          <select className="form-select" value={form.type} onChange={(e) => set('type', e.target.value)}>
            <option value="entreprise">Entreprise</option><option value="particulier">Particulier</option>
          </select></div>
        <div className="col-md-8"><label className="form-label">Nom *</label>
          <input className="form-control" value={form.name} onChange={(e) => set('name', e.target.value)} required /></div>
        <div className="col-md-6"><label className="form-label">Société</label>
          <input className="form-control" value={form.company_name} onChange={(e) => set('company_name', e.target.value)} /></div>
        <div className="col-md-6"><label className="form-label">Contact</label>
          <input className="form-control" value={form.contact_name} onChange={(e) => set('contact_name', e.target.value)} /></div>
        <div className="col-md-4"><label className="form-label">Téléphone</label>
          <input className="form-control" value={form.phone} onChange={(e) => set('phone', e.target.value)} /></div>
        <div className="col-md-4"><label className="form-label">WhatsApp</label>
          <input className="form-control" value={form.whatsapp} onChange={(e) => set('whatsapp', e.target.value)} /></div>
        <div className="col-md-4"><label className="form-label">Email</label>
          <input className="form-control" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} /></div>
        <div className="col-md-6"><label className="form-label">Adresse</label>
          <input className="form-control" value={form.address} onChange={(e) => set('address', e.target.value)} /></div>
        <div className="col-md-3"><label className="form-label">Ville</label>
          <input className="form-control" value={form.city} onChange={(e) => set('city', e.target.value)} /></div>
        <div className="col-md-3"><label className="form-label">Pays</label>
          <input className="form-control" value={form.country} onChange={(e) => set('country', e.target.value)} /></div>
        <div className="col-12"><label className="form-label">Notes</label>
          <textarea className="form-control" value={form.notes} onChange={(e) => set('notes', e.target.value)} /></div>
        <div className="col-12"><button className="btn btn-primary">{isEdit ? 'Enregistrer' : 'Créer'}</button></div>
      </div>
    </form>
  );
}
