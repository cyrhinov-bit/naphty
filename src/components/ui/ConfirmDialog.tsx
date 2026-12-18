import { Modal } from './Modal';

export default function ConfirmDialog({
  title = 'Confirmer',
  message,
  confirmLabel = 'Confirmer',
  onConfirm,
  onCancel,
  busy,
}: {
  title?: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  return (
    <Modal open title={title} onClose={onCancel}>
      <p>{message}</p>
      <div className="d-flex justify-content-end gap-2">
        <button className="btn btn-secondary" onClick={onCancel} disabled={busy}>Annuler</button>
        <button className="btn btn-danger" onClick={onConfirm} disabled={busy}>
          {busy ? 'En cours…' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
