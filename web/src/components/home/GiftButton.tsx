'use client';

import { MemoriesGiftLauncher } from '@/components/feed/MemoriesGiftModal';
import type { PaymentMethod } from '@/lib/types';

/**
 * Hero "Send Gift" pill backed by the shared honeymoon gift modal.
 */
export function GiftButton({ methods }: { methods: PaymentMethod[] }) {
  return (
    <MemoriesGiftLauncher
      className="hero-pill"
      showLabel
      displayLabel="Send Gift"
      initialMethods={methods}
      iconSize={17}
    />
  );
}
