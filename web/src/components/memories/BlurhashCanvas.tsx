'use client';

import { useEffect, useRef } from 'react';
import { decode } from 'blurhash';

/** Decodes a blurhash into a tiny canvas, used as a tile's placeholder so
 *  there's never a white flash or layout shift while the real photo loads. */
export function BlurhashCanvas({ hash }: { hash: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const size = 32;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    try {
      const pixels = decode(hash, size, size);
      const imageData = ctx.createImageData(size, size);
      imageData.data.set(pixels);
      ctx.putImageData(imageData, 0, 0);
    } catch {
      /* malformed hash — leave the canvas blank, the real image still loads */
    }
  }, [hash]);

  return <canvas ref={ref} width={size} height={size} className="mem-blurhash" aria-hidden="true" />;
}
