import { z } from "zod"
import { validTimeZone } from "../../../../lib/calendar"

const hostnamePattern =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/

const domainSchema = z
  .string()
  .trim()
  .min(1)
  .max(253)
  .transform((value) => value.toLowerCase().replace(/\.$/, ""))
  .refine((value) => hostnamePattern.test(value), "Invalid domain")

export const breakdowns = [
  "source",
  "path",
  "referrer",
  "referrer_path",
  "country",
  "city",
  "browser",
  "device",
  "os",
  "screen",
  "event",
  "prop_key",
  "prop_value",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "entry",
  "exit",
  "actor_type",
  "actor_provider",
  "actor_purpose",
  "http_status",
  "ai_funnel",
] as const

export const grains = ["minute", "hour", "day", "week"] as const

export const actorFilterValues = [
  "human",
  "agent",
  "crawler",
  "bot",
  "unknown",
  "all",
] as const

export const filterKeys = [
  "actor",
  "actor_provider",
  "actor_purpose",
  "http_status",
  "source",
  "path",
  "referrer",
  "referrer_path",
  "country",
  "city",
  "browser",
  "device",
  "os",
  "screen",
  "event",
  "prop",
  "prop_value",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
] as const

export const filterOperators = [
  "is",
  "is_not",
  "contains",
  "not_contains",
] as const

export const conversionKinds = ["event", "page"] as const

export type Breakdown = (typeof breakdowns)[number]
export type Grain = (typeof grains)[number]
export type FilterKey = (typeof filterKeys)[number]
export type FilterOperator = (typeof filterOperators)[number]
export type ConversionKind = (typeof conversionKinds)[number]
export type ActorFilterValue = (typeof actorFilterValues)[number]

export const createSiteBodySchema = z.object({
  name: z.string().trim().min(1).max(80),
  domain: domainSchema,
})

export const updateSiteBodySchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    domain: domainSchema.optional(),
  })
  .refine((value) => value.name !== undefined || value.domain !== undefined)

const filterValue = z.string().max(8192)
const filterOperatorValue = z.enum(filterOperators)

const operatorFields = {
  actor_provider_op: filterOperatorValue.optional(),
  actor_purpose_op: filterOperatorValue.optional(),
  http_status_op: filterOperatorValue.optional(),
  source_op: filterOperatorValue.optional(),
  path_op: filterOperatorValue.optional(),
  referrer_op: filterOperatorValue.optional(),
  referrer_path_op: filterOperatorValue.optional(),
  country_op: filterOperatorValue.optional(),
  city_op: filterOperatorValue.optional(),
  browser_op: filterOperatorValue.optional(),
  device_op: filterOperatorValue.optional(),
  os_op: filterOperatorValue.optional(),
  screen_op: filterOperatorValue.optional(),
  event_op: filterOperatorValue.optional(),
  prop_op: filterOperatorValue.optional(),
  prop_value_op: filterOperatorValue.optional(),
  utm_source_op: filterOperatorValue.optional(),
  utm_medium_op: filterOperatorValue.optional(),
  utm_campaign_op: filterOperatorValue.optional(),
  utm_content_op: filterOperatorValue.optional(),
  utm_term_op: filterOperatorValue.optional(),
} as const

export const statsQuerySchema = z.object({
  start: z.string().trim().min(1),
  end: z.string().trim().min(1),
  grain: z.enum(grains).optional(),
  breakdown: z.enum(breakdowns).optional(),
  tz: z.string().trim().min(1).max(64).refine(validTimeZone).optional(),
  actor: z.enum(actorFilterValues).optional(),
  actor_provider: filterValue.optional(),
  actor_purpose: filterValue.optional(),
  http_status: filterValue.optional(),
  goal: z.string().trim().min(1).max(64).optional(),
  goal_op: z.enum(["is", "is_not"]).optional(),
  source: filterValue.optional(),
  path: filterValue.optional(),
  referrer: filterValue.optional(),
  referrer_path: filterValue.optional(),
  country: filterValue.optional(),
  city: filterValue.optional(),
  browser: filterValue.optional(),
  device: filterValue.optional(),
  os: filterValue.optional(),
  screen: filterValue.optional(),
  event: filterValue.optional(),
  prop: filterValue.optional(),
  prop_value: filterValue.optional(),
  utm_source: filterValue.optional(),
  utm_medium: filterValue.optional(),
  utm_campaign: filterValue.optional(),
  utm_content: filterValue.optional(),
  utm_term: filterValue.optional(),
  ...operatorFields,
})

const conversionEventNameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_-]{1,32}$/, "Use a-z, 0-9, _ or - (max 32).")

const conversionPathPatternSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine((value) => value.startsWith("/"), "Path must start with /.")

export const createConversionBodySchema = z
  .object({
    kind: z.enum(conversionKinds).default("event"),
    eventName: conversionEventNameSchema.optional(),
    pathPattern: conversionPathPatternSchema.optional(),
    label: z.string().trim().min(1).max(80),
  })
  .superRefine((value, ctx) => {
    if (value.kind === "event") {
      if (!value.eventName) {
        ctx.addIssue({
          code: "custom",
          message: "Event name is required.",
          path: ["eventName"],
        })
      }
      return
    }
    if (!value.pathPattern) {
      ctx.addIssue({
        code: "custom",
        message: "Page path is required.",
        path: ["pathPattern"],
      })
    }
  })

export const updateConversionBodySchema = z.object({
  label: z.string().trim().min(1).max(80),
})

export const createFunnelBodySchema = z.object({
  name: z.string().trim().min(1).max(80),
  steps: z.array(z.string().trim().min(1).max(64)).min(2).max(8),
})
