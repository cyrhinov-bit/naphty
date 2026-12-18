export function LoadingState({ label }: { label?: string }) {
  return <div className="logic-state">⏳ {label ?? 'Chargement…'} </div>;
}
export function EmptyState({ message }: { message: string }) {
  return <div className="logic-state logic-empty">📭 {message}</div>;
}
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="alert alert-danger d-flex justify-content-between align-items-center">
      <span>⚠ {message}</span>
      {onRetry && (
        <button className="btn btn-sm btn-outline-danger" onClick={onRetry}>
          Réessayer
        </button>
      )}
    </div>
  );
}
