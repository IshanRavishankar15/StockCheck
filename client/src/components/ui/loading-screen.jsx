export function LoadingScreen({ label = 'Loading StockCheck' }) {
  return (
    <main className="loading-screen" role="status" aria-live="polite">
      <span className="loading-spinner" aria-hidden="true" />
      <span>{label}</span>
    </main>
  );
}
