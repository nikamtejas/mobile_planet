import { BadgeCheck, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { ProductCondition, RefurbGrade } from '@mobile-planet/types';

export function ConditionBadge({
  condition,
  grade,
}: {
  condition: ProductCondition;
  grade?: RefurbGrade | undefined;
}) {
  if (condition === 'refurbished') {
    return (
      <Badge variant="accent">
        <BadgeCheck className="h-3 w-3" aria-hidden />
        Refurbished{grade ? ` · ${grade}` : ''}
      </Badge>
    );
  }
  return (
    <Badge variant="success">
      <Sparkles className="h-3 w-3" aria-hidden />
      New
    </Badge>
  );
}
