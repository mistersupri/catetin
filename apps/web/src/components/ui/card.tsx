import * as React from 'react';
import { cn } from '@/lib/utils';

function Card({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card" className={cn('rounded-3xl border border-border/70 bg-card p-4 text-card-foreground shadow-[0_1px_2px_rgb(16_42_90/0.04),0_10px_26px_-16px_rgb(16_42_90/0.25)]', className)} {...props} />;
}
function CardTitle({ className, ...props }: React.ComponentProps<'h2'>) {
  return <h2 data-slot="card-title" className={cn('text-base font-bold', className)} {...props} />;
}
export { Card, CardTitle };
