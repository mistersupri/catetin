import { Check, ChevronDown } from 'lucide-react';
import { Select as SelectPrimitive } from 'radix-ui';
import * as React from 'react';
import { cn } from '@/lib/utils';

const EMPTY = '__empty__';

interface SelectProps {
  id?: string;
  value?: string;
  onChange?: (e: { target: { value: string } }) => void;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  'aria-label'?: string;
  children?: React.ReactNode;
}

/**
 * shadcn Select (Radix) with a styled dropdown list instead of the browser's native popup.
 * Takes `<option>` children and an `onChange(e)` with `e.target.value`, so it is a drop-in for `<select>`.
 */
function Select({ children, value, onChange, className, placeholder, ...props }: SelectProps) {
  const items = React.Children.toArray(children).filter(React.isValidElement) as Array<React.ReactElement<{ value?: string; children?: React.ReactNode; disabled?: boolean }>>;
  return (
    <SelectPrimitive.Root value={value === '' || value === undefined ? EMPTY : value} onValueChange={(v) => onChange?.({ target: { value: v === EMPTY ? '' : v } })} disabled={props.disabled} required={props.required}>
      <SelectPrimitive.Trigger
        id={props.id}
        aria-label={props['aria-label']}
        data-slot="select-trigger"
        className={cn('flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-input bg-background px-3.5 text-left text-[15px] outline-none transition focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50 data-[state=open]:border-ring data-[state=open]:ring-3 data-[state=open]:ring-ring/25 data-[placeholder]:text-muted-foreground', className)}
      >
        <span className="min-w-0 truncate"><SelectPrimitive.Value placeholder={placeholder} /></span>
        <SelectPrimitive.Icon asChild><ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden /></SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          className="z-[70] max-h-[min(20rem,var(--radix-select-content-available-height))] w-[var(--radix-select-trigger-width)] min-w-40 overflow-hidden rounded-xl border border-border bg-background p-1 text-foreground data-[state=open]:animate-in data-[state=open]:fade-in-0"
        >
          <SelectPrimitive.Viewport className="max-h-[inherit] overflow-y-auto">
            {items.map((o, i) => (
              <SelectPrimitive.Item
                key={String(o.props.value ?? i)}
                value={o.props.value === '' || o.props.value === undefined ? EMPTY : o.props.value}
                disabled={o.props.disabled}
                className="relative flex min-h-10 cursor-pointer select-none items-center rounded-lg py-2 pl-3 pr-9 text-[15px] outline-none data-[disabled]:pointer-events-none data-[highlighted]:bg-accent data-[state=checked]:font-bold data-[state=checked]:text-primary data-[disabled]:opacity-50"
              >
                <SelectPrimitive.ItemText>{o.props.children}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="absolute right-3"><Check className="size-4" aria-hidden /></SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
export { Select };
