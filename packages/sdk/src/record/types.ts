export type RecordOptions = {
  enabled?: boolean
  blockSelector?: string
  maskTextSelector?: string
  maskAllInputs?: boolean
  checkoutEveryNms?: number
  flushIntervalMs?: number
  maxBatchEvents?: number
}

export type RecordIdentity = {
  anonymousId?: string
  sessionId?: string
  actor?: {
    type?: "human" | "agent" | "crawler"
    provider?: string
    agent?: string
    runtime?: string
    taskId?: string
  }
}

export function resolveRecordOptions(
  options?: RecordOptions
): Required<
  Pick<
    RecordOptions,
    | "enabled"
    | "maskAllInputs"
    | "checkoutEveryNms"
    | "flushIntervalMs"
    | "maxBatchEvents"
  >
> &
  Pick<RecordOptions, "blockSelector" | "maskTextSelector"> {
  return {
    enabled: options?.enabled === true,
    maskAllInputs: options?.maskAllInputs !== false,
    blockSelector:
      options?.blockSelector ||
      "[data-zani-ignore],[data-zani-no-track],[data-zani-block]",
    maskTextSelector:
      options?.maskTextSelector ||
      "[data-zani-mask],.zani-mask,input[type=password],input[type=email],input[type=tel]",
    checkoutEveryNms: options?.checkoutEveryNms ?? 5 * 60 * 1000,
    flushIntervalMs: options?.flushIntervalMs ?? 4_000,
    maxBatchEvents: options?.maxBatchEvents ?? 40,
  }
}
