import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '@/ui/Icon';
import { cx } from '@/ui/primitives';
import { useNotifications } from './notifications';

const TONE = { late: 'danger', reminder: 'warning', variance: 'danger', assembly: 'brand' } as const;

/** Bell in the page header: unread count + the list of current notifications. */
export function NotificationBell() {
  const { items, unread, isRead, markRead, markAllRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const label = unread.length ? `Notifications : ${unread.length} non lue${unread.length > 1 ? 's' : ''}` : 'Notifications';
  return (
    <div className="notif" ref={ref}>
      <button type="button" className="icon-btn" aria-label={label} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)}>
        <Icon name="bell" size={18} />
        {unread.length > 0 && (
          <span className="notif__badge" data-testid="notif-badge">
            {unread.length}
          </span>
        )}
      </button>
      {open && (
        <div className="notif__panel card" role="dialog" aria-label="Notifications">
          <div className="row-between">
            <b className="card__title">Notifications</b>
            {unread.length > 0 && (
              <button type="button" className="link-btn" onClick={markAllRead}>
                Tout marquer comme lu
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="muted-sm">Aucune notification. Les rappels d'échéance et les alertes d'écart apparaîtront ici.</p>
          ) : (
            <ul className="notif__list">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    className={cx('notif__item', !isRead(n.id) && 'is-unread')}
                    data-testid="notif-item"
                    onClick={() => {
                      markRead(n.id);
                      setOpen(false);
                      navigate(n.to);
                    }}
                  >
                    <span className={`notif__dot notif__dot--${TONE[n.kind]}`} aria-hidden />
                    <span>
                      <span className="notif__title">{n.title}</span>
                      <span className="notif__body">{n.body}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
