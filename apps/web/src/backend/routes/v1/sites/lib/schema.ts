import { z } from "zod"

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
  "simulation_id",
] as const

export type Breakdown = (typeof breakdowns)[number]
export type Grain = (typeof grains)[number]
export type FilterKey = (typeof filterKeys)[number]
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

const filterValue = z.string().max(2048)

export const statsQuerySchema = z.object({
  start: z.string().trim().min(1),
  end: z.string().trim().min(1),
  grain: z.enum(grains).optional(),
  breakdown: z.enum(breakdowns).optional(),
  tz: z.string().trim().min(1).max(64).optional(),
  bots: z.enum(["0", "1"]).optional(),
  actor: z.enum(actorFilterValues).optional(),
  simulated: z.enum(["0", "1"]).optional(),
  simulation_id: filterValue.optional(),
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
})

export const actorsQuerySchema = z.object({
  start: z.string().trim().min(1),
  end: z.string().trim().min(1),
  grain: z.enum(grains).optional(),
  tz: z.string().trim().min(1).max(64).optional(),
  bots: z.enum(["0", "1"]).optional(),
  simulated: z.enum(["0", "1"]).optional(),
  simulation_id: filterValue.optional(),
})

const conversionEventNameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_-]{1,32}$/, "Use a-z, 0-9, _ or - (max 32).")

export const createConversionBodySchema = z.object({
  eventName: conversionEventNameSchema,
  label: z.string().trim().min(1).max(80),
})

export const updateConversionBodySchema = z.object({
  label: z.string().trim().min(1).max(80),
})
