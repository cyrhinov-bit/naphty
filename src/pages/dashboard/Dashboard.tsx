import { useEffect, useState } from 'react';
import KpiCard from '../../components/ui/KpiCard';
import { LoadingState, ErrorState, EmptyState } from '../../components/ui/States';
import { getDashboardStats, type DashboardStats } from '../../services/dashboard';
import { formatCurrency } from '../../utils/format';

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    setError(null);
    getDashboardStats()
      .then(setStats)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  if (loading) return <LoadingState label="Chargement du tableau de bord…" />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!stats) return <EmptyState message="Aucune donnée disponible." />;
  const empty = stats.clients === 0 && stats.devis === 0 && stats.facturesClients === 0 && stats.fournisseurs === 0;

  return (
    <div>
      <h6>Clients</h6>
      <div className="row g-3 mb-3">
        <div className="col-md-3"><KpiCard label="Clients" value={String(stats.clients)} /></div>
        <div className="col-md-3"><KpiCard label="Devis" value={String(stats.devis)} /></div>
        <div className="col-md-3"><KpiCard label="Montant des devis" value={formatCurrency(stats.montantDevis)} /></div>
        <div className="col-md-3"><KpiCard label="Factures clients" value={String(stats.facturesClients)} /></div>
        <div className="col-md-3"><KpiCard label="Total facturé" value={formatCurrency(stats.montantFactureClients)} /></div>
        <div className="col-md-3"><KpiCard label="Total encaissé" value={formatCurrency(stats.montantEncaisse)} accent="logic-kpi-ok" /></div>
        <div className="col-md-3"><KpiCard label="Reste à recevoir" value={formatCurrency(stats.resteARecevoir)} accent="logic-kpi-warn" /></div>
        <div className="col-md-3"><KpiCard label="Factures clients en retard" value={String(stats.facturesClientsEnRetard)} accent="logic-kpi-danger" /></div>
      </div>
      <h6>Fournisseurs (sommes séparées — jamais mélangées aux créances clients)</h6>
      <div className="row g-3 mb-3">
        <div className="col-md-3"><KpiCard label="Fournisseurs" value={String(stats.fournisseurs)} /></div>
        <div className="col-md-3"><KpiCard label="Factures fournisseurs" value={String(stats.facturesFournisseurs)} /></div>
        <div className="col-md-3"><KpiCard label="Total facturé (fournisseurs)" value={formatCurrency(stats.montantFournisseurs)} /></div>
        <div className="col-md-3"><KpiCard label="Total réglé" value={formatCurrency(stats.montantRegle)} accent="logic-kpi-ok" /></div>
        <div className="col-md-3"><KpiCard label="Solde à payer" value={formatCurrency(stats.soldeAPayer)} accent="logic-kpi-warn" /></div>
        <div className="col-md-3"><KpiCard label="Factures fournisseurs en retard" value={String(stats.facturesFournisseursEnRetard)} accent="logic-kpi-danger" /></div>
        <div className="col-md-3"><KpiCard label="Prestations actives" value={String(stats.prestationsActives)} /></div>
        <div className="col-md-3"><KpiCard label="Documents" value={String(stats.documents)} /></div>
      </div>
      {empty && <div className="mt-3"><EmptyState message="Base vide — 0 client, 0 devis, 0 facture, 0 fournisseur, 0 prestation, 0 document." /></div>}
    </div>
  );
}
