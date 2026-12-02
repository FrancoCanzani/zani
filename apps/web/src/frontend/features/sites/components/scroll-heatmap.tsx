import type { ScrollHeatmap } from "../api"

function pct(rate: number) {
  return `${Math.round(rate * 100)}%`
}

export function ScrollHeatmapChart({
  heatmap,
}: {
  heatmap: ScrollHeatmap
}) {
  const human = heatmap.byActor.find((row) => row.actorType === "human")
  const agent = heatmap.byActor.find((row) => row.actorType === "agent")

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Sessions" value={String(heatmap.sessions)} />
        <Stat
          label="Average depth"
          value={
            heatmap.averageDepth === null ? "—" : `${heatmap.averageDepth}%`
          }
        />
        <Stat
          label="Median depth"
          value={heatmap.medianDepth === null ? "—" : `${heatmap.medianDepth}%`}
        />
      </div>

      <div className="space-y-2 rounded-xl border border-border/70 p-3">
        <p className="text-[12px] font-medium text-muted-foreground">
          Sessions reaching depth
        </p>
        <div className="space-y-2">
          {heatmap.distribution
            .filter((row) => row.depth % 25 === 0 || row.depth === 0)
            .map((row) => (
              <DepthBar
                key={row.depth}
                label={`${row.depth}%`}
                rate={row.rate}
                sessions={row.sessions}
              />
            ))}
        </div>
      </div>

      {(human || agent) && (
        <div className="grid gap-4 md:grid-cols-2">
          {human ? <ActorScrollCard title="Humans" row={human} /> : null}
          {agent ? (
            <ActorScrollCard title="Browser agents" row={agent} />
          ) : null}
        </div>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border/70 px-3 py-2.5">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold tracking-tight">{value}</p>
    </div>
  )
}

function DepthBar({
  label,
  rate,
  sessions,
}: {
  label: string
  rate: number
  sessions: number
}) {
  return (
    <div className="grid grid-cols-[3rem_1fr_auto] items-center gap-2">
      <span className="font-mono text-[12px] text-muted-foreground">{label}</span>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-foreground/80"
          style={{ width: `${Math.max(0, Math.min(100, rate * 100))}%` }}
        />
      </div>
      <span className="font-mono text-[11px] text-muted-foreground">
        {pct(rate)} · {sessions}
      </span>
    </div>
  )
}

function ActorScrollCard({
  title,
  row,
}: {
  title: string
  row: ScrollHeatmap["byActor"][number]
}) {
  return (
    <div className="rounded-xl border border-border/70 p-3">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <p className="text-sm font-medium">{title}</p>
        <p className="font-mono text-[11px] text-muted-foreground">
          {row.sessions} sessions
        </p>
      </div>
      <div className="mb-3 grid grid-cols-2 gap-2 text-[12px]">
        <p className="text-muted-foreground">
          Avg{" "}
          <span className="font-medium text-foreground">
            {row.averageDepth === null ? "—" : `${row.averageDepth}%`}
          </span>
        </p>
        <p className="text-muted-foreground">
          Median{" "}
          <span className="font-medium text-foreground">
            {row.medianDepth === null ? "—" : `${row.medianDepth}%`}
          </span>
        </p>
      </div>
      <div className="space-y-1.5">
        {row.milestones.map((mark) => (
          <DepthBar
            key={mark.depth}
            label={`${mark.depth}%`}
            rate={mark.rate}
            sessions={mark.sessions}
          />
        ))}
      </div>
    </div>
  )
}
