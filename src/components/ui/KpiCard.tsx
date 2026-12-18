import { formatCurrency } from '../../utils/format';

export default function KpiCard({
  label,
  value,
  currency,
  accent,
}: {
  label: string;
  value: number | string;
  currency?: string;
  accent?: string;
}) {
  return (
    <div className={`card logic-kpi ${accent ?? ''}`}>
      <div className="card-body">
        <div className="logic-kpi-label">{label}</div>
        <div className="logic-kpi-value">
          {typeof value === 'number' ? formatCurrency(value, currency ?? 'FCFA') : value}
        </div>
      </div>
    </div>
  );
}
