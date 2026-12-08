import { X } from 'lucide-react';
import { Dialog as SheetPrimitive } from 'radix-ui';
import * as React from 'react';
import { cn } from '@/lib/utils';

const Sheet = SheetPrimitive.Root;

/** Bottom sheet on phones (with grab handle), centered dialog from `sm` up. */
function SheetContent({ className, children, title, ...props }: React.ComponentProps<typeof SheetPrimitive.Content> & { title: string }) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay className="fixed inset-0 z-50 bg-foreground/45 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        aria-describedby={undefined}
        className={cn(
          'fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-background outline-none duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl',
          className,
        )}
        {...props}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-11 shrink-0 rounded-full bg-border sm:hidden" aria-hidden />
        <div className="flex items-center justify-between gap-3 px-5 pb-1 pt-3">
          <SheetPrimitive.Title className="text-xl font-extrabold tracking-tight">{title}</SheetPrimitive.Title>
          <SheetPrimitive.Close aria-label="Tutup" className="grid size-10 shrink-0 place-items-center rounded-full bg-muted outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40">
            <X className="size-5" aria-hidden />
          </SheetPrimitive.Close>
        </div>
        <div className="overflow-y-auto px-5 pb-6 pt-2">{children}</div>
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}
export { Sheet, SheetContent };
