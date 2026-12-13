import { DownloadIcon, Maximize2Icon, XIcon } from "lucide-react"
import { useRef, useState, type ReactNode } from "react"

import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@components/ui/dialog"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@components/ui/input-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@components/ui/tooltip"

import { BreakdownTotal } from "./share-column"

export function BreakdownDialog<T>({
  title,
  description,
  rows,
  searchText,
  truncated,
  total,
  onExport,
  children,
}: {
  title: string
  description: string
  rows: T[]
  searchText: (row: T) => string
  truncated?: boolean
  total?: number
  onExport?: (rows: T[]) => void
  children: (rows: T[]) => ReactNode
}) {
  const [search, setSearch] = useState("")
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const query = search.trim().toLowerCase()
  const matches = query
    ? rows.filter((row) => searchText(row).toLowerCase().includes(query))
    : rows
  const count = rows.length
  const label = `${truncated ? "View top" : "View all"} ${count.toLocaleString()}`

  return (
    <Dialog onOpenChange={(open) => open && setSearch("")}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DialogTrigger asChild>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              aria-label={`${label} · ${title}`}
              className="ml-1.5 size-[26px] rounded-[7px] bg-muted text-muted-foreground"
            >
              <Maximize2Icon />
            </Button>
          </DialogTrigger>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      <DialogContent
        showCloseButton={false}
        className="flex h-[min(85dvh,40rem)] flex-col gap-0 border-border/60 sm:max-w-xl"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          inputRef.current?.focus()
        }}
      >
        <DialogHeader className="gap-0.5">
          <div className="flex items-center gap-2">
            <DialogTitle className="min-w-0 flex-1 truncate text-[15px] font-medium tracking-tight">
              {title}
            </DialogTitle>
            {onExport && (
              <Button
                type="button"
                size="xs"
                variant="outline"
                disabled={matches.length === 0}
                onClick={() => onExport(matches)}
              >
                <DownloadIcon data-icon="inline-start" />
                CSV
              </Button>
            )}
            <DialogClose asChild>
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label="Close"
              >
                <XIcon />
              </Button>
            </DialogClose>
          </div>
          <DialogDescription>
            {description}
            {truncated && ` Showing the top ${count.toLocaleString()}.`}
          </DialogDescription>
        </DialogHeader>
        <InputGroup className="mt-3 h-8 shrink-0 bg-card">
          <InputGroupInput
            ref={inputRef}
            type="search"
            placeholder="Search…"
            aria-label={`Search ${title}`}
            autoComplete="off"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              listRef.current?.scrollTo(0, 0)
            }}
          />
          <InputGroupAddon align="inline-end">
            <span role="status" className="text-xs whitespace-nowrap tabular-nums">
              {query && `${matches.length.toLocaleString()} of `}
              {count.toLocaleString()}
            </span>
          </InputGroupAddon>
        </InputGroup>
        <div
          ref={listRef}
          className="-mx-1 flex-1 overflow-y-auto overscroll-contain px-1"
        >
          {matches.length ? (
            children(matches)
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No matching results
            </p>
          )}
        </div>
        {total !== undefined && (
          <BreakdownTotal total={total} label={query ? "Overall total" : "Total"} />
        )}
      </DialogContent>
    </Dialog>
  )
}
