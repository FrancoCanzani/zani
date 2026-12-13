import type { ReactNode } from "react"

export function ShareColumn({ children }: { children: ReactNode }) {
  return (
    <span className="ml-2 inline-block w-14 shrink-0 overflow-hidden text-right text-xs whitespace-nowrap text-muted-foreground transition-[width,margin-left,opacity] duration-200 ease-out motion-reduce:transition-none can-hover:group-[:not(:hover,:has(:focus-visible))]/panel:ml-0 can-hover:group-[:not(:hover,:has(:focus-visible))]/panel:w-0 can-hover:group-[:not(:hover,:has(:focus-visible))]/panel:opacity-0">
      {children}
    </span>
  )
}

export function BreakdownTotal({
  total,
  label = "Total",
}: {
  total: number
  label?: string
}) {
  return (
    <div className="mt-1 flex shrink-0 items-center border-t border-border/60 px-2 pt-2 text-[13px] font-medium tabular-nums">
      <span className="flex-1 text-muted-foreground">{label}</span>
      {total.toLocaleString()}
      <ShareColumn>{total > 0 ? "100%" : "0%"}</ShareColumn>
    </div>
  )
}
