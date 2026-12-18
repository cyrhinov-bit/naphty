import { formatCurrency } from '../../utils/format';
export default function CurrencyDisplay({ amount, currency }: { amount: number; currency?: string }) {
  return <span>{formatCurrency(amount, currency)}</span>;
}
