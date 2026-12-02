import { Link, useMatchRoute } from "@tanstack/react-router"
import { MotionConfig, motion } from "motion/react"

const tabs = [
  {
    to: "/$slug/$siteId",
    label: "Traffic",
  },
  {
    to: "/$slug/$siteId/actors",
    label: "Actors",
  },
  {
    to: "/$slug/$siteId/revenue",
    label: "Revenue",
  },
  {
    to: "/$slug/$siteId/attribution",
    label: "Attribution",
  },
  {
    to: "/$slug/$siteId/activity",
    label: "Activity",
  },
  {
    to: "/$slug/$siteId/replay",
    label: "Replay",
  },
  {
    to: "/$slug/$siteId/heatmaps",
    label: "Heatmaps",
  },
] as const

const pillTransition = {
  type: "spring" as const,
  bounce: 0.2,
  duration: 0.5,
  opacity: { duration: 0 },
}

export function SiteNav({ slug, siteId }: { slug: string; siteId: string }) {
  const matchRoute = useMatchRoute()

  return (
    <nav
      aria-label="Site sections"
      className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex justify-center px-4"
    >
      <MotionConfig reducedMotion="user">
        <div className="pointer-events-auto isolate flex max-w-[calc(100vw-2rem)] items-center gap-1 overflow-x-auto rounded-full border border-border/70 bg-background/85 p-1 shadow-lg shadow-black/5 backdrop-blur supports-[backdrop-filter]:bg-background/70 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map(({ to, label }) => {
            const active = matchRoute({
              to,
              params: { slug, siteId },
              fuzzy: false,
              includeSearch: false,
            })

            return (
              <Link
                key={to}
                to={to}
                params={{ slug, siteId }}
                search={(prev) => ({ ...prev, live: false })}
                activeOptions={{ exact: true, includeSearch: false }}
                className="relative flex h-8 shrink-0 items-center rounded-full px-3 text-[13px] hover:bg-foreground/5 sm:px-4"
              >
                {active ? (
                  <motion.span
                    layoutId="site-nav-pill"
                    aria-hidden
                    initial={false}
                    className="absolute inset-0 bg-foreground"
                    style={{ borderRadius: 9999 }}
                    transition={pillTransition}
                  />
                ) : null}
                {/* Difference blend inverts the label as the pill slides under it. */}
                <span className="relative z-10 text-white mix-blend-difference">
                  {label}
                </span>
              </Link>
            )
          })}
        </div>
      </MotionConfig>
    </nav>
  )
}
