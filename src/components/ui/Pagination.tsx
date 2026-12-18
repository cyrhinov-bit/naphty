export default function Pagination({
  page, total, pageSize, onPage,
}: {
  page: number;
  total: number;
  pageSize: number;
  onPage: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="d-flex gap-1 align-items-center mt-2 no-print">
      <button className="btn btn-sm btn-outline-secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>‹</button>
      <span className="small">Page {page} / {pages} ({total})</span>
      <button className="btn btn-sm btn-outline-secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>›</button>
    </div>
  );
}
