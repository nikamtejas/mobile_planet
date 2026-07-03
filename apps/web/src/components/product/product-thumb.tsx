import Image from 'next/image';
import { Smartphone } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Product image, or a branded placeholder when no image is available. */
export function ProductThumb({
  title,
  imageUrl,
  className,
  sizes = '(max-width: 768px) 50vw, 25vw',
  priority = false,
}: {
  title: string;
  imageUrl?: string | undefined;
  className?: string;
  sizes?: string;
  /** Set on the LCP image (e.g. the PDP gallery hero) so it gets preloaded. */
  priority?: boolean;
}) {
  if (imageUrl) {
    return (
      <Image
        src={imageUrl}
        alt={title}
        fill
        sizes={sizes}
        priority={priority}
        className={cn('object-contain', className)}
      />
    );
  }
  return (
    <div
      className={cn(
        'flex items-center justify-center bg-gradient-to-br from-primary/10 to-accent/10',
        className,
      )}
    >
      <Smartphone className="h-1/3 w-1/3 text-muted-foreground/40" strokeWidth={1} aria-hidden />
      <span className="sr-only">{title}</span>
    </div>
  );
}
