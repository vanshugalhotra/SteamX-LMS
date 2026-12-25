import { Input as InputPrimitive } from '@base-ui/react/input';
import { cn } from '@/lib/utils';
import { controlClass, readOnlyClass } from './control-styles';

type InputProps = Omit<InputPrimitive.Props, 'className'> & { className?: string };

export function Input({ className, ...props }: InputProps) {
  return (
    <InputPrimitive
      data-slot="input"
      className={cn(controlClass, readOnlyClass, 'h-11 px-3', className)}
      {...props}
    />
  );
}
