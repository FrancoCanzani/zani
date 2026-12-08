import type { ReactNode } from "react"

export function SettingsSection({
  id,
  title,
  description,
  action,
  children,
}: {
  id: string
  title: string
  description: string
  action?: ReactNode
  children?: ReactNode
}) {
  return (
    <section
      id={id}
      className="scroll-mt-24 rounded-2xl border border-border bg-card shadow-card"
    >
      <div className="flex items-start justify-between gap-4 px-5 py-4">
        <div className="min-w-0 space-y-1">
          <h2 className="text-[15px] font-normal tracking-tight">{title}</h2>
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {children ? (
        <div className="border-t border-border/60 px-5 py-4">{children}</div>
      ) : null}
    </section>
  )
}
