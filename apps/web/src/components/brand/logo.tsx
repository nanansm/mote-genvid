import Image from 'next/image';

/**
 * Mote brand mark — used in nav, login, emails (raster fallback inline).
 * Square logogram from mote-klir; falls back to text wordmark if needed.
 */
export function Logo({
  size = 28,
  showWordmark = true,
  className,
}: {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-2 ${className ?? ''}`}>
      <Image
        src="/logogramsquare.webp"
        alt="Mote"
        width={size}
        height={size}
        priority
        className="rounded"
      />
      {showWordmark && (
        <span className="text-base font-bold tracking-tight text-foreground">
          Genvid<span className="text-primary">·</span>
          <span className="text-muted-foreground">motekreatif</span>
        </span>
      )}
    </span>
  );
}
