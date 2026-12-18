export default function DataTable({
  head, children, responsive = true,
}: {
  head: React.ReactNode;
  children: React.ReactNode;
  responsive?: boolean;
}) {
  const table = (
    <table className="table table-hover mb-0">
      <thead><tr>{head}</tr></thead>
      <tbody>{children}</tbody>
    </table>
  );
  return responsive ? <div className="table-responsive card">{table}</div> : <div className="card">{table}</div>;
}
