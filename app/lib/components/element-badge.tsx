import { Badge } from '@/components/ui/badge';

export function ElementBadge({ element, className = '' }: { element: string; className?: string }) {
  const normalized = element.toLowerCase();
  return <Badge variant="outline" className={`element-badge-${normalized} ${className}`}>{element}</Badge>;
}
