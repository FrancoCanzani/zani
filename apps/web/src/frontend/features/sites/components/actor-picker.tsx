import { useState } from "react"
import { CheckIcon } from "lucide-react"
import { cn } from "cn"

import { Button } from "@components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@components/ui/popover"

import {
  actorFilterLabels,
  actorFilterValues,
  defaultActor,
  type ActorFilterValue,
} from "../lib/search"

export function ActorPicker({
  value,
  onChange,
}: {
  value: ActorFilterValue
  onChange: (value: ActorFilterValue) => void
}) {
  const [open, setOpen] = useState(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant={value === defaultActor ? "ghost" : "secondary"}
          size="toolbar"
          aria-label="Actor"
        >
          {actorFilterLabels[value]}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="min-w-40 w-auto gap-0 p-1">
        {actorFilterValues.map((id) => (
          <button
            key={id}
            type="button"
            className={cn(
              "relative flex w-full cursor-default items-center gap-1.5 rounded-md py-1 pr-7 pl-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring select-none hover:bg-accent hover:text-accent-foreground",
              value === id && "bg-accent text-accent-foreground"
            )}
            onClick={() => {
              onChange(id)
              setOpen(false)
            }}
          >
            {actorFilterLabels[id]}
            {value === id ? (
              <CheckIcon className="pointer-events-none absolute right-2 size-3.5" />
            ) : null}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  )
}
