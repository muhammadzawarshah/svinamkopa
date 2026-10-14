import { Camera } from 'lucide-react';
import type { WeddingConfig } from '@/lib/types';

export function MemoriesHero({ config, totalMemories, totalGuests, onAdd }: {
  config: WeddingConfig;
  totalMemories: number;
  totalGuests: number;
  onAdd: () => void;
}) {
  return (
    <header className="mem-hero">
      <span className="mem-hero-eyebrow">{config.coupleNames} · {config.dateLabel}</span>
      <h1 className="mem-hero-title">{config.pageTitle}</h1>
      {totalMemories > 0 && (
        <p className="mem-hero-counts">{totalMemories} moments · {totalGuests} guests</p>
      )}
      <button type="button" className="mem-hero-cta" onClick={onAdd}>
        <Camera size={18} />Add yours
      </button>
    </header>
  );
}
