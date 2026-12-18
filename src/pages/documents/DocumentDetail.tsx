import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import type { DocumentRow } from '../../types/database';
import { LoadingState, ErrorState } from '../../components/ui/States';
import { signedUrl } from '../../services/documents';
import DocumentPreview from '../../components/ui/DocumentPreview';
import { formatDate } from '../../utils/format';

export default function DocumentDetail() {
  const { id } = useParams();
  const [doc, setDoc] = useState<DocumentRow | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.from('documents').select('*').eq('id', id).single()
      .then(({ data, error: e }) => { if (e) setError(e.message); else setDoc(data as DocumentRow); });
  }, [id]);

  if (error) return <ErrorState message={error} />;
  if (!doc) return <LoadingState />;

  return (
    <div className="row g-3">
      <div className="col-md-4">
        <div className="card"><div className="card-body">
          <h5>{doc.name}</h5>
          <p className="small mb-1">Fichier d'origine : {doc.original_filename}</p>
          <p className="small mb-1">Type : {doc.mime_type} · Taille : {(doc.file_size / 1024).toFixed(0)} Ko</p>
          <p className="small mb-1">Importé : {formatDate(doc.uploaded_at)} · Catégorie : {doc.category}</p>
          {doc.description && <p className="small">{doc.description}</p>}
          <button className="btn btn-sm btn-primary" onClick={() => signedUrl(doc.storage_path, 300).then((u) => window.open(u, '_blank'))}>Télécharger (URL signée)</button>
        </div></div>
      </div>
      <div className="col-md-8"><div className="card"><div className="card-body"><DocumentPreview doc={doc} /></div></div></div>
    </div>
  );
}
