import { record } from "@rrweb/record"

import { newId, pagePath, uuidPattern } from "../utils"

import { createRecordTransport } from "./transport"
import {
  resolveRecordOptions,
  type RecordIdentity,
  type RecordOptions,
} from "./types"

export type { RecordOptions } from "./types"

type StopFn = () => void

export function installRecording(input: {
  writeKey: string
  recordingsUrl: URL
  options?: RecordOptions
  getIdentity: () => RecordIdentity
}) {
  const options = resolveRecordOptions(input.options)
  if (!options.enabled) return () => {}

  const transport = createRecordTransport({
    writeKey: input.writeKey,
    recordingsUrl: input.recordingsUrl,
  })

  let recordingId = ""
  let seq = 0
  let started = false
  let stopped = false
  let startFailed = false
  let buffer: unknown[] = []
  let bufferStartedAt = 0
  let flushTimer: ReturnType<typeof setInterval> | undefined
  let stopRecord: StopFn | undefined
  let inflight = Promise.resolve()
  let starting: Promise<void> | undefined

  const identity = () => input.getIdentity()

  const enqueue = (task: () => Promise<void>) => {
    inflight = inflight.then(task).catch(() => {})
    return inflight
  }

  const ensureStarted = () => {
    if (started || stopped || startFailed) return Promise.resolve()
    if (starting) return starting
    starting = enqueue(async () => {
      if (started || stopped || startFailed) return
      const ids = identity()
      if (!ids.sessionId || !uuidPattern.test(ids.sessionId)) {
        starting = undefined
        return
      }
      const nextId = newId()
      const response = await transport.post({
        action: "start",
        recordingId: nextId,
        sessionId: ids.sessionId,
        anonymousId: ids.anonymousId,
        path: pagePath(),
        actor: ids.actor,
      })
      if (!response || !response.ok) {
        startFailed = true
        starting = undefined
        return
      }
      recordingId = nextId
      started = true
    })
    return starting
  }

  const sendChunk = async (keepalive = false) => {
    if (!started || !recordingId || buffer.length === 0) return
    const events = buffer
    const startedAt = bufferStartedAt || Date.now()
    const endedAt = Date.now()
    buffer = []
    bufferStartedAt = 0
    const currentSeq = seq
    seq += 1
    const response = await transport.post(
      {
        action: "chunk",
        recordingId,
        seq: currentSeq,
        events,
        startedAt,
        endedAt,
      },
      keepalive
    )
    if (!response) {
      buffer = events.concat(buffer)
      bufferStartedAt = startedAt
      seq = currentSeq
    }
  }

  const flush = (keepalive = false) => enqueue(() => sendChunk(keepalive))

  const onEmit = (event: unknown) => {
    if (stopped) return
    void ensureStarted().then(() => {
      if (!started || stopped) return
      if (buffer.length === 0) bufferStartedAt = Date.now()
      buffer.push(event)
      if (buffer.length >= options.maxBatchEvents) void flush()
    })
  }

  stopRecord = record({
    emit: onEmit,
    maskAllInputs: options.maskAllInputs,
    maskInputOptions: {
      password: true,
      email: true,
      tel: true,
      text: options.maskAllInputs,
      textarea: options.maskAllInputs,
      number: options.maskAllInputs,
      select: options.maskAllInputs,
      url: true,
      search: true,
    },
    blockClass: "zani-block",
    blockSelector: options.blockSelector || undefined,
    maskTextClass: "zani-mask",
    maskTextSelector: options.maskTextSelector || undefined,
    checkoutEveryNms: options.checkoutEveryNms,
    recordCanvas: false,
    collectFonts: false,
    inlineStylesheet: true,
  }) as StopFn | undefined

  flushTimer = setInterval(() => {
    void flush()
  }, options.flushIntervalMs)

  const unloadFinalize = (status: "completed" | "incomplete") => {
    if (!started || !recordingId || stopped) return
    stopped = true
    const id = recordingId
    const events = buffer
    const startedAt = bufferStartedAt || Date.now()
    const endedAt = Date.now()
    buffer = []
    bufferStartedAt = 0
    const currentSeq = seq
    if (events.length > 0) {
      seq += 1
      void transport.post(
        {
          action: "chunk",
          recordingId: id,
          seq: currentSeq,
          events,
          startedAt,
          endedAt,
        },
        true
      )
    }
    void transport.post(
      {
        action: "finalize",
        recordingId: id,
        status,
        endedAt,
      },
      true
    )
    started = false
  }

  const onHide = () => {
    if (document.visibilityState === "hidden") void flush(true)
  }
  const onPageHide = () => {
    unloadFinalize("incomplete")
  }

  addEventListener("visibilitychange", onHide)
  addEventListener("pagehide", onPageHide)

  return () => {
    if (flushTimer) clearInterval(flushTimer)
    removeEventListener("visibilitychange", onHide)
    removeEventListener("pagehide", onPageHide)
    try {
      stopRecord?.()
    } catch {
      // ignore
    }
    unloadFinalize("completed")
  }
}
