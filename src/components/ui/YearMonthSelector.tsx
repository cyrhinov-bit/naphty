import { Link } from 'react-router-dom';
import { MOIS_FR } from '../../types/database';

export default function YearMonthSelector({
  years, year, base,
}: {
  years: number[];
  year?: number;
  base: string;
}) {
  return (
    <div className="d-flex flex-wrap gap-2 align-items-center mb-3 no-print">
      <div className="btn-group">
        {years.map((y) => (
          <Link
            key={y}
            to={`/${base}/year/${y}`}
            className={`btn btn-sm ${y === year ? 'btn-primary' : 'btn-outline-primary'}`}
          >
            {y}
          </Link>
        ))}
      </div>
      {year && (
        <span className="text-muted small">
          {MOIS_FR.map((_, i) => i + 1).length === 12 ? `12 mois — ${year}` : ''}
        </span>
      )}
    </div>
  );
}
