import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { createSupplierInvoice } from '../../services/supplierInvoices';
import { nextNumber } from '../../utils/invoice';
import { todayISO } from '../../utils/format';
import { ErrorState } from '../../components/ui/States';

export default function SupplierInvoiceForm() {
  const navigate = useNavigate();
  const [suppliers, setSuppliers] = useState<{ id: string; name: string }[]>([]);
  const [f, setF] = useState({ supplier_id: '', internal_number: '', supplier_number: '', invoice_date: todayISO(), due_date: '', description: '', subtotal: 0, tax: 0, notes: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const year = new Date().getFullYear();

  useEffect(() => {
    supabase.from('suppliers').select('id,name').order('name').then(({ data }) => setSuppliers((data ?? []) as typeof suppliers));
    supabase.from('supplier_invoices').select('internal_number').like('internal_number', `FF-${year}-%`).then(({ data }) => {
      setF((x) => ({ ...x, internal_number: nextNumber('FF', year, ((data ?? []) as { internal_number: string }[]).map((r) => r.internal_number)) }));
    });
  }, []);

  const total = Number(f.subtotal) + Number(f.tax);

  return (
    <form className="card" onSubmit={(e) => {
      e.preventDefault();
      if (!f.supplier_id) { setError('Fournisseur obligatoire.'); return; }
      if (total <= 0) { setError('Montant TTC invalide.'); return; }
      setBusy(true);
      createSupplierInvoice({ ...f, supplier_number: f.supplier_number || null, due_date: f.due_date || null, description: f.description || null, notes: f.notes || null, subtotal: Number(f.subtotal), tax: Number(f.tax), total })
        .then(() => navigate('/supplier-invoices')).catch((er: Error) => { setError(er.message); setBusy(false); });
    }}>
      <div className="card-body row g-3">
        {error && <div className="col-12"><ErrorState message={error} /></div>}
        <div className="col-md-4"><label className="form-label">Fournisseur *</label>
          <select className="form-select" value={f.supplier_id} onChange={(e) => setF({ ...f, supplier_id: e.target.value })} required>
            <option value="">— Choisir —</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select></div>
        <div className="col-md-4"><label className="form-label">N° interne (FF-AAAA-NNNN)</label><input className="form-control" value={f.internal_number} onChange={(e) => setF({ ...f, internal_number: e.target.value })} required /></div>
        <div className="col-md-4"><label className="form-label">N° facture fournisseur</label><input className="form-control" value={f.supplier_number} onChange={(e) => setF({ ...f, supplier_number: e.target.value })} placeholder="Conserver le numéro d'origine" /></div>
        <div className="col-md-3"><label className="form-label">Date facture</label><input className="form-control" type="date" value={f.invoice_date} onChange={(e) => setF({ ...f, invoice_date: e.target.value })} required /></div>
        <div className="col-md-3"><label className="form-label">Échéance</label><input className="form-control" type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></div>
        <div className="col-md-6"><label className="form-label">Désignation</label><input className="form-control" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
        <div className="col-md-4"><label className="form-label">Montant HT</label><input className="form-control" type="number" min={0} step="0.01" value={f.subtotal} onChange={(e) => setF({ ...f, subtotal: Number(e.target.value) })} /></div>
        <div className="col-md-4"><label className="form-label">TVA</label><input className="form-control" type="number" min={0} step="0.01" value={f.tax} onChange={(e) => setF({ ...f, tax: Number(e.target.value) })} /></div>
        <div className="col-md-4 d-flex align-items-end"><strong>TTC : {total.toLocaleString('fr-FR')}</strong></div>
        <div className="col-12"><button className="btn btn-primary" disabled={busy}>{busy ? 'Création…' : 'Créer la facture'}</button></div>
      </div>
    </form>
  );
}
