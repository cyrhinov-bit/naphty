import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getSettings, saveSettings } from '../../services/settings';
import { LoadingState, ErrorState } from '../../components/ui/States';

export default function SettingsPage() {
  const [id, setId] = useState<string | undefined>(undefined);
  const [f, setF] = useState({ company_name: 'Naphty Service', logo_url: '', address: '', phone: '', whatsapp: '', email: '', website: '', rccm: '', tax_number: '', currency: 'FCFA', tax_rate: 18, payment_terms: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    getSettings().then((s) => {
      if (s) { setId(s.id); setF({ company_name: s.company_name, logo_url: s.logo_url ?? '', address: s.address ?? '', phone: s.phone ?? '', whatsapp: s.whatsapp ?? '', email: s.email ?? '', website: s.website ?? '', rccm: s.rccm ?? '', tax_number: s.tax_number ?? '', currency: s.currency, tax_rate: Number(s.tax_rate), payment_terms: s.payment_terms ?? '' }); }
    }).catch((e: Error) => setError(e.message)).finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  return (
    <form className="card" onSubmit={(e) => {
      e.preventDefault();
      const payload = { ...f, logo_url: f.logo_url || null, tax_rate: Number(f.tax_rate) };
      saveSettings(id, payload as never).then(() => setOk(true)).catch((er: Error) => setError(er.message));
    }}>
      <div className="card-body row g-3">
        {error && <div className="col-12"><ErrorState message={error} /></div>}
        {ok && <div className="col-12"><div className="alert alert-success">Paramètres enregistrés. Utilisés dans les PDF.</div></div>}
        <div className="col-md-6"><label className="form-label">Nom entreprise</label><input className="form-control" value={f.company_name} onChange={set('company_name')} /></div>
        <div className="col-md-6"><label className="form-label">Logo (URL Storage bucket logos)</label><input className="form-control" value={f.logo_url} onChange={set('logo_url')} /></div>
        <div className="col-md-6"><label className="form-label">Adresse</label><input className="form-control" value={f.address} onChange={set('address')} /></div>
        <div className="col-md-3"><label className="form-label">Téléphone</label><input className="form-control" value={f.phone} onChange={set('phone')} /></div>
        <div className="col-md-3"><label className="form-label">WhatsApp</label><input className="form-control" value={f.whatsapp} onChange={set('whatsapp')} /></div>
        <div className="col-md-4"><label className="form-label">Email</label><input className="form-control" value={f.email} onChange={set('email')} /></div>
        <div className="col-md-4"><label className="form-label">Site web</label><input className="form-control" value={f.website} onChange={set('website')} /></div>
        <div className="col-md-4"><label className="form-label">Devise</label><input className="form-control" value={f.currency} onChange={set('currency')} /></div>
        <div className="col-md-4"><label className="form-label">RCCM</label><input className="form-control" value={f.rccm} onChange={set('rccm')} /></div>
        <div className="col-md-4"><label className="form-label">N° contribuable</label><input className="form-control" value={f.tax_number} onChange={set('tax_number')} /></div>
        <div className="col-md-4"><label className="form-label">TVA par défaut %</label><input className="form-control" type="number" min={0} step="0.01" value={f.tax_rate} onChange={(e) => setF({ ...f, tax_rate: Number(e.target.value) })} /></div>
        <div className="col-12"><label className="form-label">Conditions de paiement</label><textarea className="form-control" value={f.payment_terms} onChange={set('payment_terms')} /></div>
        <div className="col-12 d-flex gap-2">
          <button className="btn btn-primary">Enregistrer</button>
          <Link className="btn btn-outline-secondary" to="/settings/users">Utilisateurs autorisés</Link>
        </div>
      </div>
    </form>
  );
}
