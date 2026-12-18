import { useState } from 'react';

export default function FileUploader({ onFile }: { onFile: (f: File) => Promise<void> | void }) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  return (
    <div className="card">
      <div className="card-body">
        <label className="form-label">Fichier (PDF, DOC, DOCX, JPG, PNG — max 15 Mo)</label>
        <input
          className="form-control"
          type="file"
          accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
          disabled={busy}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setBusy(true);
            setProgress(`Importation de ${f.name}…`);
            try { await onFile(f); setProgress(`Succès : ${f.name}`); }
            catch (err) { setProgress(`Erreur : ${(err as Error).message}`); }
            finally { setBusy(false); e.target.value = ''; }
          }}
        />
        {progress && <div className="small mt-2">{progress}</div>}
      </div>
    </div>
  );
}
