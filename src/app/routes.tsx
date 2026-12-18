import { createBrowserRouter, Navigate } from 'react-router-dom';
import App from './App';
import ProtectedRoute from '../components/layout/ProtectedRoute';
import Login from '../pages/auth/Login';
import Dashboard from '../pages/dashboard/Dashboard';
import ClientsList from '../pages/clients/ClientsList';
import ClientForm from '../pages/clients/ClientForm';
import ClientDetail from '../pages/clients/ClientDetail';
import QuotesList from '../pages/quotes/QuotesList';
import QuoteCreation from '../pages/quotes/QuoteCreation';
import QuoteDetail from '../pages/quotes/QuoteDetail';
import ClientInvoicesIndex from '../pages/client-invoices/ClientInvoicesIndex';
import ClientInvoicesYear from '../pages/client-invoices/ClientInvoicesYear';
import ClientInvoicesMonth from '../pages/client-invoices/ClientInvoicesMonth';
import ClientInvoiceDetail from '../pages/client-invoices/ClientInvoiceDetail';
import ClientInvoiceForm from '../pages/client-invoices/ClientInvoiceForm';
import SuppliersList from '../pages/suppliers/SuppliersList';
import SupplierForm from '../pages/suppliers/SupplierForm';
import SupplierDetail from '../pages/suppliers/SupplierDetail';
import SupplierInvoicesIndex from '../pages/supplier-invoices/SupplierInvoicesIndex';
import SupplierInvoicesYear from '../pages/supplier-invoices/SupplierInvoicesYear';
import SupplierInvoicesMonth from '../pages/supplier-invoices/SupplierInvoicesMonth';
import SupplierInvoiceDetail from '../pages/supplier-invoices/SupplierInvoiceDetail';
import SupplierInvoiceForm from '../pages/supplier-invoices/SupplierInvoiceForm';
import ServicesList from '../pages/services/ServicesList';
import ServiceForm from '../pages/services/ServiceForm';
import DocumentsList from '../pages/documents/DocumentsList';
import DocumentDetail from '../pages/documents/DocumentDetail';
import SettingsPage from '../pages/settings/SettingsPage';
import UsersPage from '../pages/settings/UsersPage';

export const router = createBrowserRouter([
  { path: '/login', element: <Login />, handle: { title: 'Connexion' } },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <App />,
        children: [
          { path: '/', element: <Navigate to="/dashboard" replace /> },
          { path: '/dashboard', element: <Dashboard />, handle: { title: 'Tableau de bord', subtitle: 'Activité Naphty Service en temps réel' } },
          { path: '/clients', element: <ClientsList />, handle: { title: 'Clients' } },
          { path: '/clients/new', element: <ClientForm />, handle: { title: 'Nouveau client' } },
          { path: '/clients/:id', element: <ClientDetail />, handle: { title: 'Fiche client' } },
          { path: '/clients/:id/edit', element: <ClientForm />, handle: { title: 'Modifier client' } },
          { path: '/quotes', element: <QuotesList />, handle: { title: 'Devis' } },
          { path: '/quotes/new', element: <QuoteCreation />, handle: { title: 'Nouveau devis' } },
          { path: '/quotes/:id/edit', element: <QuoteCreation />, handle: { title: 'Modifier devis' } },
          { path: '/quotes/:id', element: <QuoteDetail />, handle: { title: 'Devis' } },
          // Factures clients : Année → Mois → Liste
          { path: '/client-invoices', element: <ClientInvoicesIndex />, handle: { title: 'Factures clients', subtitle: 'Année → Mois → Factures' } },
          { path: '/client-invoices/new', element: <ClientInvoiceForm />, handle: { title: 'Nouvelle facture client' } },
          { path: '/client-invoices/year/:year', element: <ClientInvoicesYear />, handle: { title: 'Factures clients — année' } },
          { path: '/client-invoices/month/:year/:month', element: <ClientInvoicesMonth />, handle: { title: 'Factures clients — mois' } },
          { path: '/client-invoices/:id', element: <ClientInvoiceDetail />, handle: { title: 'Facture client' } },
          // Compat ancien chemin /invoices → redirection
          { path: '/invoices', element: <Navigate to="/client-invoices" replace /> },
          { path: '/invoices/new', element: <Navigate to="/client-invoices/new" replace /> },
          { path: '/invoices/year/:year', element: <Navigate to="/client-invoices" replace /> },
          { path: '/invoices/month/:year/:month', element: <Navigate to="/client-invoices" replace /> },
          { path: '/invoices/:id', element: <Navigate to="/client-invoices" replace /> },
          // Alias spec HINOVAPP : /factures → registre mensuel (défaut 2026/9)
          { path: '/factures', element: <Navigate to="/client-invoices/month/2026/9" replace /> },
          // Fournisseurs
          { path: '/suppliers', element: <SuppliersList />, handle: { title: 'Fournisseurs' } },
          { path: '/suppliers/new', element: <SupplierForm />, handle: { title: 'Nouveau fournisseur' } },
          { path: '/suppliers/:id', element: <SupplierDetail />, handle: { title: 'Fiche fournisseur' } },
          { path: '/suppliers/:id/edit', element: <SupplierForm />, handle: { title: 'Modifier fournisseur' } },
          // Factures fournisseurs : Année → Mois → Liste
          { path: '/supplier-invoices', element: <SupplierInvoicesIndex />, handle: { title: 'Factures fournisseurs', subtitle: 'Année → Mois → Factures' } },
          { path: '/supplier-invoices/new', element: <SupplierInvoiceForm />, handle: { title: 'Nouvelle facture fournisseur' } },
          { path: '/supplier-invoices/year/:year', element: <SupplierInvoicesYear />, handle: { title: 'Factures fournisseurs — année' } },
          { path: '/supplier-invoices/month/:year/:month', element: <SupplierInvoicesMonth />, handle: { title: 'Factures fournisseurs — mois' } },
          { path: '/supplier-invoices/:id', element: <SupplierInvoiceDetail />, handle: { title: 'Facture fournisseur' } },
          // Prestations
          { path: '/services', element: <ServicesList />, handle: { title: 'Prestations', subtitle: 'Catalogue Naphty Service (forfait, heure, jour…)' } },
          { path: '/services/new', element: <ServiceForm />, handle: { title: 'Nouvelle prestation' } },
          { path: '/services/:id', element: <ServiceForm />, handle: { title: 'Prestation' } },
          // Documents
          { path: '/documents', element: <DocumentsList />, handle: { title: 'Documents', subtitle: 'Bibliothèque centralisée (PDF, Word, images)' } },
          { path: '/documents/:id', element: <DocumentDetail />, handle: { title: 'Document' } },
          // Paramètres
          { path: '/settings', element: <SettingsPage />, handle: { title: 'Paramètres', subtitle: 'Identité Naphty Service, TVA, numérotation' } },
          { path: '/settings/users', element: <UsersPage />, handle: { title: 'Utilisateurs autorisés' } },
        ],
      },
    ],
  },
  { path: '*', element: <div className="logic-state">404 — Page introuvable. <a href="/dashboard">Retour</a></div> },
]);
