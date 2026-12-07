import { useEffect } from 'react';
import VerifyPanel from './VerifyPanel.jsx';
import Icon from './Icon.jsx';

export default function VerifyModal({ campaignId, initialData, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/80 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Verify draw"
    >
      <div className="card my-8 w-full max-w-2xl animate-slideUp p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold">Verify this draw</h2>
            <p className="text-sm text-slate-400">
              Everything below is computed by your own browser, not by our server.
            </p>
          </div>
          <button className="btn-ghost h-9 w-9 p-0" onClick={onClose} aria-label="Close" title="Close">
            <Icon name="x" size={18} />
          </button>
        </div>
        <VerifyPanel campaignId={campaignId} initialData={initialData} />
      </div>
    </div>
  );
}
