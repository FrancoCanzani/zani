import { Skeleton } from "@components/ui/skeleton"

export function AppBootSkeleton() {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="h-14 bg-background">
        <div className="mx-auto flex h-full w-full max-w-5xl items-center justify-between gap-6 px-4 sm:px-6">
          <Skeleton className="h-6 w-16 rounded-md" />
          <Skeleton className="size-8 rounded-full" />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 pt-8 pb-8 sm:px-6">
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-8 w-24" />
        </div>
        <div className="space-y-3">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      </main>
    </div>
  )
}

export function WorkspacePendingSkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-8">
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-9 w-32" />
        <Skeleton className="h-9 w-24" />
      </div>
      <div className="space-y-2">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-11 w-full rounded-lg" />
        ))}
      </div>
    </div>
  )
}

export function WorkspacePeopleSkeleton() {
  return (
    <section className="space-y-4">
      <div className="space-y-1.5">
        <Skeleton className="h-5 w-20" />
        <Skeleton className="h-4 w-56" />
      </div>
      <div className="divide-y divide-border/60 rounded-2xl border border-border bg-card px-4 shadow-card">
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            className="flex items-center justify-between gap-3 py-3"
          >
            <div className="min-w-0 space-y-1.5">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3 w-48" />
            </div>
            <Skeleton className="h-7 w-20 rounded-md" />
          </div>
        ))}
      </div>
    </section>
  )
}

export function WorkspaceSettingsSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-10">
      <div className="space-y-4">
        <Skeleton className="h-4 w-10" />
        <div className="space-y-2">
          <Skeleton className="h-10 w-44" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>

      <section className="space-y-4">
        <div className="space-y-2">
          <Skeleton className="h-4 w-12" />
          <Skeleton className="h-9 w-full rounded-md" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-4 w-10" />
          <Skeleton className="h-9 w-full rounded-md" />
        </div>
        <Skeleton className="h-9 w-16 rounded-md" />
      </section>

      <WorkspacePeopleSkeleton />
    </div>
  )
}
