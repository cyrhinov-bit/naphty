import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import { usePageTitle } from '../../hooks/usePageTitle';

export default function AppLayout() {
  const { title, subtitle } = usePageTitle();
  return (
    <div className="logic-shell">
      <Sidebar />
      <div className="logic-main">
        <Header title={title} subtitle={subtitle} />
        <main className="logic-content">
          <Outlet />
        </main>
        <footer className="logic-footer">Naphty Service — React + Supabase</footer>
      </div>
    </div>
  );
}
