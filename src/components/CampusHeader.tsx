import type { CSSProperties, ReactNode } from 'react';

interface CampusHeaderProps {
  title: string;
  eyebrow: ReactNode;
  variant?: 'map' | 'schedule' | 'block';
  accent?: string;
  children: ReactNode;
}

export default function CampusHeader({ title, eyebrow, variant = 'map', accent, children }: CampusHeaderProps) {
  return (
    <header
      className="mero-hero mero-enter"
      data-variant={variant}
      style={accent ? { '--mero-hero-accent': accent } as CSSProperties : undefined}
    >
      <div className="relative z-1 min-w-0">
        <div className="mero-campus-label"><span aria-hidden="true" />{eyebrow}</div>
        <h1 className="mero-title">{title}</h1>
        {children}
      </div>
      <div className="mero-hero-art" aria-hidden="true">
        <i /><i /><i /><i /><i />
      </div>
    </header>
  );
}
