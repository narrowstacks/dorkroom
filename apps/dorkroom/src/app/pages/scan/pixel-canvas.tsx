import { useEffect, useRef } from 'react';

interface PixelCanvasProps {
  pixels: ImageData;
  className?: string;
}

/** Draws pixels held in memory. The words beside it say what they show. */
export function PixelCanvas({ pixels, className }: PixelCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    canvasRef.current?.getContext('2d')?.putImageData(pixels, 0, 0);
  }, [pixels]);
  return (
    <canvas
      ref={canvasRef}
      width={pixels.width}
      height={pixels.height}
      aria-hidden="true"
      className={className}
    />
  );
}
