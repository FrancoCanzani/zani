import { Link, useMatchRoute } from "@tanstack/react-router"
import {
  ChartColumnIcon,
  PlayIcon,
  Rows3Icon,
  SettingsIcon,
  SparklesIcon,
} from "lucide-react"
import { MotionConfig, motion } from "motion/react"
import { cn } from "cn"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@components/ui/tooltip"

const tabs = [
  {
    to: "/$slug/$siteId",
    label: "Traffic",
    icon: ChartColumnIcon,
    dashboard: true,
  },
  {
    to: "/$slug/$siteId/ai",
    label: "AI",
    icon: SparklesIcon,
    dashboard: true,
  },
  {
    to: "/$slug/$siteId/activity",
    label: "Activity",
    icon: Rows3Icon,
    dashboard: true,
  },
  {
    to: "/$slug/$siteId/replay",
    label: "Replay",
    icon: PlayIcon,
    dashboard: true,
  },
  {
    to: "/$slug/$siteId/settings",
    label: "Settings",
    icon: SettingsIcon,
    dashboard: false,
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
        <div
          className={cn(
            "pointer-events-auto flex items-center gap-0.5 rounded-full bg-primary p-1 text-primary-foreground shadow-[0_6px_20px_rgb(20_20_28/0.12),0_1px_2px_rgb(20_20_28/0.08)]"
          )}
        >
          {tabs.map(({ to, label, icon: Icon, dashboard }) => {
            const active = matchRoute({
              to,
              params: { slug, siteId },
              fuzzy: false,
              includeSearch: false,
            })

            return (
              <Tooltip key={to} delayDuration={400}>
                <TooltipTrigger asChild>
                  <Link
                    to={to}
                    params={{ slug, siteId }}
                    search={
                      dashboard
                        ? (prev) => ({ ...prev, live: false })
                        : undefined
                    }
                    activeOptions={{ exact: true, includeSearch: false }}
                    aria-label={label}
                    className="group/tab relative flex size-7 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/80"
                  >
                    {active ? (
                      <motion.span
                        layoutId="site-nav-pill"
                        aria-hidden
                        initial={false}
                        className="absolute inset-0 rounded-full bg-[#3b3c45] dark:bg-[#d1d2da]"
                        transition={pillTransition}
                      />
                    ) : null}
                    <Icon
                      className={cn(
                        "relative z-10 size-3.5 transition-colors",
                        active
                          ? "text-primary-foreground"
                          : "text-[#9a9ca6] group-hover/tab:text-primary-foreground dark:text-[#6e707a]"
                      )}
                    />
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={10}>
                  {label}
                </TooltipContent>
              </Tooltip>
            )
          })}
        </div>
      </MotionConfig>
    </nav>
  )
}
