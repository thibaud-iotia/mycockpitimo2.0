/**
 * React ports of the design-system components used by the mockup (Button, Badge, ProgressBar, ProgressRing),
 * plus the small recurring patterns of the mockup (pill toggles, switches, status chips, cards).
 * Visual rules (sizes, gradients, radii) follow the Certflix DS bundle; styling lives in styles/app.css.
 */
import { forwardRef, useId, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

// ---------------------------------------------------------------- Button
export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'outline';
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', block, className, type = 'button', ...rest },
  ref,
) {
  return <button ref={ref} type={type} className={cx('btn', `btn--${variant}`, `btn--${size}`, block && 'btn--block', className)} {...rest} />;
});

// ---------------------------------------------------------------- Badge
export type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info';
export function Badge({ tone = 'neutral', dot, children, className, ...rest }: HTMLAttributes<HTMLSpanElement> & { tone?: Tone; dot?: boolean }) {
  return (
    <span className={cx('badge', `badge--${tone}`, className)} {...rest}>
      {dot && <span className="badge__dot" aria-hidden />}
      {children}
    </span>
  );
}

/** Small status chip used in lists (Exact / Écart mineur / Payé / Analysé...). */
export type ChipTone = 'success' | 'warning' | 'danger' | 'neutral' | 'muted';
export function Chip({ tone, children, className }: { tone: ChipTone; children: ReactNode; className?: string }) {
  return <span className={cx('chip', `chip--${tone}`, className)}>{children}</span>;
}

// ---------------------------------------------------------------- ProgressBar
const fills = { brand: 'var(--grad-brand)', accent: 'var(--grad-accent)', amber: 'linear-gradient(90deg,#FFC24B,#F5A623)' } as const;
export function ProgressBar({ value, max = 100, tone = 'brand', label }: { value: number; max?: number; tone?: keyof typeof fills; label?: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label={label}>
      <div className="progress__fill" style={{ width: pct + '%', background: fills[tone] }} />
    </div>
  );
}

// ---------------------------------------------------------------- ProgressRing
const ringStops = { brand: ['#FF5A70', '#F5254A'], accent: ['#2FE3A6', '#0BB77C'], amber: ['#FFC24B', '#F5A623'] } as const;
export function ProgressRing({
  value,
  size = 88,
  stroke = 8,
  tone = 'brand',
  label,
  sublabel,
}: {
  value: number;
  size?: number;
  stroke?: number;
  tone?: keyof typeof ringStops;
  label?: string;
  sublabel?: string;
}) {
  const gid = useId().replace(/:/g, '');
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  const [a, b] = ringStops[tone];
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={`${label ?? Math.round(pct)}${sublabel ?? ' %'}`}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }} aria-hidden>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={a} />
            <stop offset="100%" stopColor={b} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-inset)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${gid})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (pct / 100) * c}
          style={{ transition: 'stroke-dashoffset var(--dur-slow) var(--ease-out)' }}
        />
      </svg>
      <div className="ring__label">
        <span style={{ fontSize: size * 0.26 }}>{label ?? Math.round(pct) + '%'}</span>
        {sublabel && <small>{sublabel}</small>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Pill (toggle chip) & PillGroup
export function Pill({
  active,
  tone = 'ink',
  size = 'md',
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { active: boolean; tone?: 'ink' | 'brand' | 'soft' | 'success'; size?: 'sm' | 'md' | 'lg' }) {
  return <button type="button" aria-pressed={active} className={cx('pill', `pill--${size}`, active && `pill--on-${tone}`, className)} {...rest} />;
}

// ---------------------------------------------------------------- Switch
export function Switch({ checked, onChange, label, sub }: { checked: boolean; onChange: (v: boolean) => void; label: string; sub?: string }) {
  return (
    <div className="switch-row">
      <div>
        <div className="switch-row__label">{label}</div>
        {sub && <div className="switch-row__sub">{sub}</div>}
      </div>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} className={cx('switch', checked && 'switch--on')} onClick={() => onChange(!checked)}>
        <span className="switch__thumb" />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- Card & misc
export function Card({ className, tone, ...rest }: HTMLAttributes<HTMLDivElement> & { tone?: 'danger' | 'info' | 'success' | 'warning' | 'accent' }) {
  return <div className={cx('card', tone && `card--${tone}`, className)} {...rest} />;
}

export const CardTitle = ({ children, as: As = 'h2' }: { children: ReactNode; as?: 'h2' | 'h3' }) => <As className="card__title">{children}</As>;

export function Stat({ label, value, tone, testId }: { label: string; value: ReactNode; tone?: 'success' | 'warning'; testId?: string }) {
  return (
    <div className={cx('card stat', tone && `card--${tone}`, tone && `stat--${tone}`)} data-testid={testId}>
      <div className="stat__label">{label}</div>
      <div className="stat__value">{value}</div>
    </div>
  );
}

export function Wordmark({ size = 18 }: { size?: number }) {
  return (
    <span className="wordmark" style={{ fontSize: size }}>
      Mycockpit<span>imo</span>
    </span>
  );
}

export function Monogram({ size = 36 }: { size?: number }) {
  return (
    <span className="monogram" style={{ width: size, height: size, fontSize: size * 0.47, borderRadius: size * 0.3 }} aria-hidden>
      M
    </span>
  );
}

export { cx };
