import type { ReactNode } from "react"

export function ShareColumn({ children }: { children: ReactNode }) {
  return (
    <span className="ml-2 inline-block w-14 shrink-0 overflow-hidden text-right text-xs whitespace-nowrap text-muted-foreground transition-[width,margin-left,opacity] duration-200 ease-out motion-reduce:transition-none can-hover:group-[:not(:hover,:has(:focus-visible))]/panel:ml-0 can-hover:group-[:not(:hover,:has(:focus-visible))]/panel:w-0 can-hover:group-[:not(:hover,:has(:focus-visible))]/panel:opacity-0">
      {children}
    </span>
  )
}
