export default function SearchBar({
  value, onChange, placeholder = 'Rechercher…',
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <input
      className="form-control"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function FilterBar({ children }: { children: React.ReactNode }) {
  return <div className="d-flex flex-wrap gap-2 align-items-end">{children}</div>;
}
