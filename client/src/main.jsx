import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

function App() {
  const [health, setHealth] = React.useState({ state: 'checking' });

  React.useEffect(() => {
    const controller = new AbortController();
    fetch('/api/v1/health', { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.data?.database ?? 'API unavailable');
        return body.data;
      })
      .then((data) => setHealth({ state: 'ready', ...data }))
      .catch((error) => {
        if (error.name !== 'AbortError') setHealth({ state: 'error', message: error.message });
      });
    return () => controller.abort();
  }, []);

  return (
    <main className="page-shell">
      <section className="status-card" aria-labelledby="app-title">
        <div className="brand-mark" aria-hidden="true">SC</div>
        <p className="eyebrow">Inventory management</p>
        <h1 id="app-title">StockCheck</h1>
        <p className="intro">Your inventory workspace is being prepared.</p>
        <div className="service-status" role="status" aria-live="polite">
          <span className={`status-dot ${health.state}`} aria-hidden="true" />
          {health.state === 'checking' && 'Checking API and database…'}
          {health.state === 'ready' && 'API connected · MongoDB connected'}
          {health.state === 'error' && `Service unavailable · ${health.message}`}
        </div>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode><App /></React.StrictMode>,
);
