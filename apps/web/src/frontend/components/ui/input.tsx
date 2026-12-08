import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const inputVariants = cva(
  "w-full min-w-0 border border-input bg-card transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-xs file:text-foreground placeholder:text-tertiary-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
  {
    variants: {
      size: {
        xs: "h-6 rounded-md px-2 text-xs",
        sm: "h-8 rounded-md px-2.5 text-sm",
      },
    },
    defaultVariants: {
      size: "sm",
    },
  }
)

function Input({
  className,
  type,
  size = "sm",
  ...props
}: Omit<React.ComponentProps<"input">, "size"> &
  VariantProps<typeof inputVariants>) {
  return (
    <input
      type={type}
      data-slot="input"
      data-size={size}
      className={cn(inputVariants({ size, className }))}
      {...props}
    />
  )
}

export { Input }
