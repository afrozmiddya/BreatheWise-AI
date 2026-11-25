import type { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  elevated?: boolean;
  accentTop?: boolean;
}

export function Card({
  children,
  className = '',
  elevated = false,
  accentTop = false,
  ...rest
}: CardProps) {
  return (
    <div
      className={[
        'rounded-2xl transition-colors',
        elevated ? 'surface-elevated shadow-sm' : 'surface-card shadow-xs',
        accentTop ? 'border-t-2 border-t-emerald-500/70' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 px-5 pt-5 pb-3 ${className}`}>
      {children}
    </div>
  );
}

export function CardTitle({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <h2
      className={`text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50 ${className}`}
    >
      {children}
    </h2>
  );
}

export function CardDescription({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p className={`mt-1 text-sm text-slate-600 dark:text-slate-400 ${className}`}>{children}</p>
  );
}

export function CardContent({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`px-5 pb-5 ${className}`}>{children}</div>;
}
