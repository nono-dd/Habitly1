import { useEffect } from 'react';
import { dismissNotice, useNotice } from '../../hooks/useNotice.ts';
import { Icon } from './Icon.tsx';
import { IconButton } from './kit.tsx';

/** Barre du bas : ce qui vient d'être fait, et de quoi le défaire. */
export function NoticeBar() {
  const notice = useNotice();

  useEffect(() => {
    if (!notice?.seconds) return;
    const id = window.setTimeout(() => dismissNotice(notice), notice.seconds * 1000);
    return () => window.clearTimeout(id);
  }, [notice]);

  if (!notice) return null;
  const { message, action, error } = notice;
  return (
    <div
      role={error ? 'alert' : 'status'}
      className="flex shrink-0 items-center gap-3 bg-surface py-1.5 pl-4 pr-1.5 max-md:rounded-card max-md:shadow-nav md:border-t md:border-line"
    >
      {error ? (
        <Icon name="alert" size={20} className="shrink-0 text-danger" />
      ) : (
        <Icon name="check" size={16} stroke={2.4} className="shrink-0 text-ink" />
      )}
      <span className="min-w-0 flex-1 break-words text-sm leading-snug text-ink">{message}</span>
      {action && (
        <button
          onClick={() => {
            // Retiré d'abord : l'action peut poser son propre message.
            dismissNotice(notice);
            void action.run();
          }}
          aria-label={action.description}
          className="min-h-11 shrink-0 px-2 text-sm font-semibold text-action-link"
        >
          {action.label}
        </button>
      )}
      <IconButton icon="x" label="Masquer le message" onClick={() => dismissNotice(notice)} />
    </div>
  );
}
