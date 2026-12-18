import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listDocuments, uploadDocument, deleteDocument, signedUrl } from '../../services/documents';
import { DOCUMENT_CATEGORIES } from '../../types/database';
import SearchBar, { FilterBar } from '../../components/ui/SearchBar';
import FileUploader from '../../components/ui/FileUploader';
import DataTable from '../../components/tables/DataTable';
import { LoadingState, ErrorState, EmptyState } from '../../components/ui/States';
import { formatDate } from '../../utils/format';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

function size(n: number) {
  if (n > 1048576) return `${(n / 1048576).toFixed(1)} Mo`;
  return `${(n / 1024).toFixed(0)} Ko`;
}

export default function DocumentsList() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listDocuments>>>([]);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [meta, setMeta] = useState({ category: 'general', description: '' });

  const load = () => {
    setLoading(true); setError(null);
    listDocuments({ search: q, category: cat || undefined }).then(setRows).catch((e: Error) => setError(e.message)).finally(() => setLoading(false));
  };
  useEffect(load, []);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); });

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div>
      <div className="row g-3 mb-3">
        <div className="col-md-7">
          <div className="d-flex gap-2 mb-2 flex-wrap">
            <div className="flex-grow-1"><SearchBar value={q} onChange={setQ} placeholder="Nom, mots-clés…" /></div>
            <FilterBar>
              <select className="form-select" value={cat} onChange={(e) => setCat(e.target.value)}>
                <option value="">Toutes catégories</option>{DOCUMENT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <button className="btn btn-outline-secondary" onClick={load}>Filtrer</button>
            </FilterBar>
          </div>
          {rows.length === 0 ? <EmptyState message="Zéro document. Importez PDF, DOC, DOCX, JPG, PNG." /> : (
            <DataTable head={<><th>Nom</th><th>Type</th><th>Taille</th><th>Importé</th><th>Catégorie</th><th></th></>}>
              {rows.map((d) => (
                <tr key={d.id}>
                  <td><Link to={`/documents/${d.id}`}>{d.name}</Link></td>
                  <td className="small">{d.mime_type}</td><td>{size(d.file_size)}</td>
                  <td>{formatDate(d.uploaded_at)}</td><td>{d.category}</td>
                  <td className="text-end">
                    <button className="btn btn-sm btn-outline-primary me-1" onClick={() => signedUrl(d.storage_path, 300).then((u) => window.open(u, '_blank')).catch((e: Error) => setError(e.message))}>Ouvrir</button>
                    <button className="btn btn-sm btn-outline-danger" onClick={() => setConfirm(d.id)}>Supprimer</button>
                  </td>
                </tr>
              ))}
            </DataTable>
          )}
        </div>
        <div className="col-md-5">
          <div className="card mb-2"><div className="card-body row g-2">
            <h6>Importation</h6>
            <div className="col-6"><label className="form-label">Catégorie</label>
              <select className="form-select" value={meta.category} onChange={(e) => setMeta({ ...meta, category: e.target.value })}>
                {DOCUMENT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select></div>
            <div className="col-6"><label className="form-label">Description</label><input className="form-control" value={meta.description} onChange={(e) => setMeta({ ...meta, description: e.target.value })} /></div>
          </div></div>
          <FileUploader onFile={(f) => uploadDocument(f, meta).then(load)} />
          <div className="alert alert-secondary mt-2 small">Bucket privé : aperçu/téléchargement via URL signées à durée limitée. Le type réel est validé (MIME + taille), pas seulement l'extension.</div>
        </div>
      </div>
      {confirm && (
        <ConfirmDialog message="Supprimer ce document (métadonnées + fichier) ? Confirmation requise." onCancel={() => setConfirm(null)}
          onConfirm={() => {
            const d = rows.find((r) => r.id === confirm);
            if (d) deleteDocument(d).then(() => { setConfirm(null); load(); }).catch((e: Error) => setError(e.message));
          }} />
      )}
    </div>
  );
}
