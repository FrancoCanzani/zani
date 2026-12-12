import { DownloadIcon, XIcon } from "lucide-react"

import { Button } from "@components/ui/button"
import {
  SheetClose,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@components/ui/sheet"

export function ExportSheetHeader({
  title,
  description,
  onExport,
}: {
  title: string
  description: string
  onExport: () => void
}) {
  return (
    <SheetHeader>
      <div className="flex items-center gap-2">
        <SheetTitle className="min-w-0 flex-1 truncate">{title}</SheetTitle>
        <Button type="button" size="xs" variant="outline" onClick={onExport}>
          <DownloadIcon data-icon="inline-start" />
          CSV
        </Button>
        <SheetClose asChild>
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-label="Close"
          >
            <XIcon />
          </Button>
        </SheetClose>
      </div>
      <SheetDescription>{description}</SheetDescription>
    </SheetHeader>
  )
}
