import * as React from 'react'
import { Eye, EyeOff } from 'lucide-react'

import { cn } from '@/lib/utils'

const inputClass = cn(
  'file:text-foreground placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground dark:bg-input/30 border-input h-9 w-full min-w-0 rounded-md border bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
  'focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]',
  'aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive',
)

/** A password Input gets an eye button to show/hide what was typed. */
function PasswordReveal({ className, disabled, ...props }: React.ComponentProps<'input'>) {
  const [visible, setVisible] = React.useState(false)
  return (
    <div className="relative w-full min-w-0">
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        disabled={disabled}
        data-slot="input"
        className={cn(inputClass, 'pr-10', className)}
      />
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        title={visible ? 'Hide password' : 'Show password'}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-50"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  )
}

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  if (type === 'password') return <PasswordReveal className={className} {...props} />
  return <input type={type} data-slot="input" className={cn(inputClass, className)} {...props} />
}

export { Input }
