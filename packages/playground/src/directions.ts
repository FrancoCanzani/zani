import type { ScenarioAction, ScenarioDefinition, SimulationMode } from "./types"

const clickTextRe = /^click\s+text\s+(.+)$/i
const clickRe = /^click\s+(.+)$/i
const fillRe = /^fill\s+(\S+)\s+(.+)$/i
const goRe = /^(?:go(?:to)?|open|visit)\s+(\/\S*)$/i
const waitRe = /^wait\s+(\d+)(?:ms)?$/i
const trackRe = /^track\s+(\S+)(?:\s+(\/\S*))?$/i

export function parseDirections(
  raw: string,
  options?: { mode?: SimulationMode }
): { ok: true; scenario: ScenarioDefinition } | { ok: false; message: string } {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"))

  if (lines.length === 0) {
    return { ok: false, message: "Add at least one direction line." }
  }

  const actions: ScenarioAction[] = []
  for (const line of lines) {
    const go = goRe.exec(line)
    if (go) {
      actions.push({ type: "goto", path: go[1]!, note: line })
      continue
    }
    const wait = waitRe.exec(line)
    if (wait) {
      actions.push({
        type: "wait",
        ms: Math.min(10_000, Math.max(0, Number(wait[1]))),
        note: line,
      })
      continue
    }
    const clickText = clickTextRe.exec(line)
    if (clickText) {
      actions.push({
        type: "click_text",
        text: clickText[1]!.trim(),
        note: line,
      })
      continue
    }
    const click = clickRe.exec(line)
    if (click) {
      actions.push({
        type: "click",
        selector: click[1]!.trim(),
        note: line,
      })
      continue
    }
    const fill = fillRe.exec(line)
    if (fill) {
      actions.push({
        type: "fill",
        selector: fill[1]!.trim(),
        value: fill[2]!.trim(),
        note: line,
      })
      continue
    }
    const track = trackRe.exec(line)
    if (track) {
      actions.push({
        type: "track",
        name: track[1]!,
        path: track[2],
        note: line,
      })
      continue
    }
    return {
      ok: false,
      message: `Unrecognized direction: “${line}”. Use go /path, click selector, click text Label, fill selector value, wait 500, or track event_name.`,
    }
  }

  const firstGoto = actions.find((action) => action.type === "goto")
  const mode = options?.mode ?? "browser_agent"
  const scenario: ScenarioDefinition = {
    id: "custom-directions",
    name: "Custom directions",
    description: "Agent run from free-form directions.",
    mode,
    initialPath: firstGoto?.type === "goto" ? firstGoto.path : "/",
    actions,
    expected: {
      minPageviews: actions.filter((action) => action.type === "goto").length,
      hasJourney: true,
      actorType: mode === "human" ? "human" : "agent",
      actorProvider: mode === "browser_agent" ? "simulated:playground" : undefined,
      notes: ["Compiled from custom directions"],
    },
  }

  return { ok: true, scenario }
}

export function formatActionStep(action: ScenarioAction, index: number): string {
  const note = "note" in action && action.note ? ` — ${action.note}` : ""
  switch (action.type) {
    case "goto":
      return `${index + 1}. Go to ${action.path}${note}`
    case "click":
      return `${index + 1}. Click ${action.selector}${note}`
    case "click_text":
      return `${index + 1}. Click text “${action.text}”${note}`
    case "fill":
      return `${index + 1}. Fill ${action.selector}${note}`
    case "submit":
      return `${index + 1}. Submit ${action.selector}${note}`
    case "wait":
      return `${index + 1}. Wait ${action.ms}ms${note}`
    case "track":
      return `${index + 1}. Track ${action.name}${note}`
    case "http_get":
      return `${index + 1}. HTTP GET ${action.path}${note}`
    case "server_event":
      return `${index + 1}. Server ${action.collectType} ${action.path}${note}`
    case "expect_status":
      return `${index + 1}. Expect status ${action.status}${note}`
    case "abandon":
      return `${index + 1}. Abandon${note}`
    default: {
      const exhaustive: never = action
      return exhaustive
    }
  }
}
