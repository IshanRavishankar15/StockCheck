import { ArrowUpRight, Boxes, Package, ScanSearch } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../features/auth/auth-context.jsx';

export function DashboardPage() {
  const { user } = useAuth();
  return (
    <div className="welcome-page">
      <div className="welcome-heading">
        <div>
          <p className="eyebrow">Your workspace</p>
          <h1>Good to see you, {user?.name?.split(' ')[0]}.</h1>
          <p className="welcome-copy">Your inventory operations will come together here.</p>
        </div>
        <span className="welcome-date">STOCKCHECK WORKSPACE</span>
      </div>
      <section className="getting-started-card" aria-labelledby="getting-started-title">
        <div className="getting-started-icon"><Boxes size={21} /></div>
        <div className="getting-started-content">
          <p className="eyebrow">A good place to begin</p>
          <h2 id="getting-started-title">Your inventory, all in one place.</h2>
          <p>StockCheck keeps product details, on-hand quantities, and every stock movement connected to one clear record.</p>
          <div className="getting-started-actions">
            <Link className="button button-primary" to="/products">Explore products <ArrowUpRight size={16} /></Link>
            <span>Inventory tools are being brought online in stages.</span>
          </div>
        </div>
        <div className="getting-started-art" aria-hidden="true"><div className="art-card"><Package size={23} /><span /><span /><span /></div><div className="art-card art-card-back"><ScanSearch size={18} /></div></div>
      </section>
      <section className="quick-links" aria-label="Workspace modules">
        <Link className="quick-link-card" to="/products"><span className="quick-icon green"><Package size={18} /></span><span><strong>Product catalog</strong><small>Manage your item details</small></span><ArrowUpRight size={16} /></Link>
        <Link className="quick-link-card" to="/movements"><span className="quick-icon blue"><Boxes size={18} /></span><span><strong>Stock activity</strong><small>Keep changes traceable</small></span><ArrowUpRight size={16} /></Link>
      </section>
    </div>
  );
}

export function WorkspacePlaceholderPage({ title, description }) {
  return (
    <section className="module-placeholder">
      <div className="placeholder-icon"><Package size={21} /></div>
      <p className="eyebrow">Workspace module</p>
      <h1>{title}</h1>
      <p>{description}</p>
      <span className="module-status"><span />Available in the next build stage</span>
    </section>
  );
}

export function NotFoundPage() {
  return <section className="module-placeholder"><div className="placeholder-icon"><ScanSearch size={21} /></div><p className="eyebrow">Page not found</p><h1>We couldn’t find that page.</h1><p>Return to your dashboard to continue working.</p><Link className="button button-primary" to="/dashboard">Go to dashboard</Link></section>;
}
