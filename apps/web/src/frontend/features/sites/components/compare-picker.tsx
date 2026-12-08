import { useState } from "react"
import { CheckIcon, ChevronDownIcon } from "lucide-react"
import type { DateRange } from "react-day-picker"
import { cn } from "cn"

import { Button } from "@components/ui/button"
import { Calendar } from "@components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@components/ui/popover"

import {
  compareModeLabels,
  type CompareMode,
} from "../lib/search"

type Panel = "modes" | "custom"

function parseBound(value: string | undefined): Date | undefined {
  if (!value) return undefined
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  if (!match) return undefined
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12)
}

function formatDay(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

const modes = ["off", "previous", "yoy", "custom"] as const satisfies ReadonlyArray<CompareMode>

export function ComparePicker({
  mode,
  compareFrom,
  compareTo,
  onMode,
  onCustom,
}: {
  mode: CompareMode
  compareFrom?: string
  compareTo?: string
  onMode: (mode: Exclude<CompareMode, "custom">) => void
  onCustom: (from: string, to: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [panel, setPanel] = useState<Panel>("modes")
  const [draft, setDraft] = useState<DateRange | undefined>(() => ({
    from: parseBound(compareFrom),
    to: parseBound(compareTo),
  }))

  const today = new Date()
  today.setHours(23, 59, 59, 999)
  const label =
    mode === "custom" && compareFrom && compareTo
      ? "Custom compare"
      : compareModeLabels[mode]

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) setPanel("modes")
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant={mode === "off" ? "outline" : "secondary"}
          size="xs"
          className="gap-1.5"
          aria-label="Compare"
        >
          {label}
          <ChevronDownIcon
            data-icon="inline-end"
            className={cn(
              "text-muted-foreground transition-transform",
              open && "rotate-180"
            )}
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className={cn(
          "gap-0 p-1",
          panel === "modes" ? "min-w-40 w-auto" : "w-fit p-3"
        )}
      >
        {panel === "modes" ? (
          modes.map((id) => (
            <button
              key={id}
              type="button"
              className={cn(
                "relative flex w-full cursor-default items-center gap-1.5 rounded-md py-1 pr-7 pl-2 text-xs outline-none select-none hover:bg-accent hover:text-accent-foreground",
                mode === id && "bg-accent text-accent-foreground"
              )}
              onClick={() => {
                if (id === "custom") {
                  setDraft({
                    from: parseBound(compareFrom),
                    to: parseBound(compareTo),
                  })
                  setPanel("custom")
                  return
                }
                onMode(id)
                setOpen(false)
              }}
            >
              {compareModeLabels[id]}
              {mode === id ? (
                <CheckIcon className="pointer-events-none absolute right-2 size-3.5" />
              ) : null}
            </button>
          ))
        ) : (
          <>
            <Calendar
              mode="range"
              numberOfMonths={2}
              showOutsideDays={false}
              disabled={{ after: today }}
              className="w-fit p-0 [--cell-radius:var(--radius-sm)] [--cell-size:--spacing(8)]"
              classNames={{
                months: "relative flex flex-row gap-6",
                month: "flex w-fit flex-col gap-3",
              }}
              selected={draft}
              onSelect={setDraft}
              defaultMonth={
                draft?.from
                  ? new Date(
                      draft.from.getFullYear(),
                      draft.from.getMonth(),
                      1
                    )
                  : undefined
              }
            />
            <div className="mt-3 flex w-full items-center gap-1.5 border-t pt-2">
              <Button
                type="button"
                size="xs"
                variant="ghost"
                onClick={() => setPanel("modes")}
              >
                Back
              </Button>
              <Button
                type="button"
                size="xs"
                className="ml-auto"
                disabled={!draft?.from || !draft?.to}
                onClick={() => {
                  if (!draft?.from || !draft?.to) return
                  onCustom(formatDay(draft.from), formatDay(draft.to))
                  setOpen(false)
                }}
              >
                Apply
              </Button>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  )
}
