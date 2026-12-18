import { useEffect, useState } from 'react';
import type { DocumentRow } from '../../types/database';
import { signedUrl } from '../../services/documents';

export default function DocumentPreview({ doc }: { doc: DocumentRow }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    signedUrl(doc.storage_path, 600).then(setUrl).catch((e: Error) => setError(e.message));
  }, [doc]);
  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!url) return <div className="logic-state">Génération de l'aperçu sécurisé…</div>;
  if (doc.mime_type === 'application/pdf')
    return <iframe title={doc.name} src={url} style={{ width: '100%', height: 500, border: 0 }} />;
  if (doc.mime_type.startsWith('image/'))
    return <img src={url} alt={doc.name} style={{ maxWidth: '100%' }} />;
  return (
    <div className="logic-state">
      Aperçu non disponible pour Word ({doc.original_filename}). Utilisez le téléchargement
      pour l'ouvrir dans un logiciel compatible.
      <br /><a className="btn btn-sm btn-primary mt-2" href={url} target="_blank" rel="noreferrer">Télécharger</a>
    </div>
  );
}
