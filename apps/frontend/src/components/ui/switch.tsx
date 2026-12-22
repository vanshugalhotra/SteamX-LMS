import { Switch as SwitchPrimitive } from '@base-ui/react/switch';
import { cn } from '@/lib/utils';

type SwitchProps = Omit<SwitchPrimitive.Root.Props, 'className'> & {
  label: string;
  className?: string;
};

export function Switch({ label, className, ...props }: SwitchProps) {
  return (
    <label
      className={cn(
        'inline-flex min-h-11 cursor-pointer items-center gap-3 text-sm text-neutral-800 has-data-disabled:cursor-not-allowed has-data-disabled:text-neutral-500',
        className,
      )}
    >
      <SwitchPrimitive.Root
        className="inline-flex h-6 w-10 shrink-0 rounded-full bg-neutral-400 p-0.5 transition-colors outline-none hover:bg-neutral-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-checked:bg-primary data-checked:hover:bg-primary-dark data-disabled:opacity-50 motion-reduce:transition-none"
        {...props}
      >
        <SwitchPrimitive.Thumb className="size-5 rounded-full bg-white transition-transform data-checked:translate-x-4 motion-reduce:transition-none" />
      </SwitchPrimitive.Root>
      {label}
    </label>
  );
}
