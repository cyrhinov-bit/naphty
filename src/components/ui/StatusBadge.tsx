const LABELS: Record<string, string> = {
  brouillon: 'Brouillon',
  envoye: 'Envoyé',
  accepte: 'Accepté',
  refuse: 'Refusé',
  expire: 'Expiré',
  annule: 'Annulé',
  a_payer: 'À payer',
  partiellement_payee: 'Partiellement payée',
  partiellement_reglee: 'Partiellement réglée',
  payee: 'Payée',
  reglee: 'Réglée',
  en_retard: 'En retard',
  annulee: 'Annulée',
  ADMIN: 'ADMIN',
  USER: 'USER',
  actif: 'Actif',
  inactif: 'Inactif',
};

const CLASSES: Record<string, string> = {
  brouillon: 'text-bg-secondary',
  envoye: 'text-bg-info',
  accepte: 'text-bg-success',
  refuse: 'text-bg-danger',
  expire: 'text-bg-dark',
  annule: 'text-bg-dark',
  a_payer: 'text-bg-warning',
  partiellement_payee: 'text-bg-primary',
  partiellement_reglee: 'text-bg-primary',
  payee: 'text-bg-success',
  reglee: 'text-bg-success',
  en_retard: 'text-bg-danger',
  annulee: 'text-bg-dark',
  actif: 'text-bg-success',
  inactif: 'text-bg-secondary',
};

export default function StatusBadge({ status }: { status: string }) {
  return <span className={`badge ${CLASSES[status] ?? 'text-bg-secondary'}`}>{LABELS[status] ?? status}</span>;
}
