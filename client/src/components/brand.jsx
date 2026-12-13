import { Boxes } from 'lucide-react';

export function Brand({ compact = false }) {
  return (
    <div className={`brand-lockup${compact ? ' brand-lockup-compact' : ''}`}>
      <span className="brand-icon" aria-hidden="true"><Boxes size={19} strokeWidth={2.2} /></span>
      <span>StockCheck</span>
    </div>
  );
}
