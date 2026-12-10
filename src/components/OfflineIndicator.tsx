import React from 'react';
import {CheckCircle2, CloudUpload, WifiOff} from 'lucide-react';
import {useCart} from '../context/CartContext';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {TRANSLATIONS} from '../i18n/translations';

export const OfflineIndicator: React.FC = () => {
  const {lang, pendingOutboxCount, flushedToast} = useCart();
  const isOnline = useOnlineStatus();
  const t = TRANSLATIONS[lang];

  if (flushedToast) {
    return (
      <div
        role="status"
        className="bg-emerald-700 text-white px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 text-center"
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{t.outboxFlushedToast}</span>
      </div>
    );
  }

  if (isOnline && pendingOutboxCount === 0) return null;

  return (
    <div
      role="status"
      className="bg-amber-600 text-white px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 text-center"
    >
      {!isOnline ? (
        <WifiOff className="w-3.5 h-3.5 shrink-0" />
      ) : (
        <CloudUpload className="w-3.5 h-3.5 shrink-0" />
      )}
      <span>
        {pendingOutboxCount > 0
          ? `${pendingOutboxCount} ${t.outboxPendingBanner}`
          : t.offlineBanner}
      </span>
    </div>
  );
};
