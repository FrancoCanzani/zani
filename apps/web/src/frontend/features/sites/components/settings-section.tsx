import type { ReactNode } from "react"

export function SettingsSection({
  id,
  title,
  action,
  children,
}: {
  id: string
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section
      id={id}
      className="flex min-w-0 flex-col rounded-xl bg-panel p-4 dark:border dark:shadow-card"
    >
      <div className="flex min-h-6 flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-normal tracking-tight">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function SettingsEmpty({ children }: { children: ReactNode }) {
  return (
    <p className="flex min-h-20 flex-1 items-center justify-center pt-3 pb-9 text-center text-xs text-muted-foreground [overflow-wrap:anywhere]">
      {children}
    </p>
  )
}
