import type { ReactNode } from "react"

import { cn } from "@lib/utils"

export function OnboardingFrame({
  step,
  width = "max-w-sm",
  children,
}: {
  step?: number
  width?: "max-w-sm" | "max-w-lg"
  children: ReactNode
}) {
  return (
    <div className="flex min-h-svh flex-col">
      <main
        className={cn(
          "mx-auto flex w-full flex-1 flex-col justify-center px-6 py-16",
          width
        )}
      >
        {children}
      </main>
      <div className="flex h-10 items-start justify-center">
        {step && <OnboardingSteps step={step} total={2} />}
      </div>
    </div>
  )
}

function OnboardingSteps({ step, total }: { step: number; total: number }) {
  return (
    <div
      className="flex items-center gap-2"
      role="group"
      aria-label={`Step ${step} of ${total}`}
    >
      {Array.from({ length: total }, (_, index) => {
        const number = index + 1
        return (
          <span
            key={number}
            aria-current={number === step ? "step" : undefined}
            className={cn(
              "size-2 rounded-full",
              number <= step ? "bg-foreground" : "bg-foreground/20"
            )}
          />
        )
      })}
    </div>
  )
}
