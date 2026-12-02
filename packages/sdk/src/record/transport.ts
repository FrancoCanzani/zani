type IngestBody =
  | {
      action: "start"
      recordingId: string
      sessionId: string
      anonymousId?: string
      path?: string
      simulationId?: string
      actor?: RecordIdentityActor
    }
  | {
      action: "chunk"
      recordingId: string
      seq: number
      events: unknown[]
      startedAt: number
      endedAt: number
    }
  | {
      action: "finalize"
      recordingId: string
      status: "completed" | "incomplete" | "failed"
      endedAt?: number
    }

type RecordIdentityActor = {
  type?: "human" | "agent" | "crawler"
  provider?: string
  agent?: string
  runtime?: string
  taskId?: string
}

export function createRecordTransport(input: {
  writeKey: string
  recordingsUrl: URL
}) {
  const post = (body: IngestBody, keepalive = false) =>
    fetch(input.recordingsUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-write-key": input.writeKey,
      },
      body: JSON.stringify(body),
      keepalive,
    }).catch(() => undefined)

  return { post }
}
