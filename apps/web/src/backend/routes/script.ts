import { browserScript, replayScript } from "@zani-analytics/sdk/browser-script"

const headers = {
  "content-type": "text/javascript; charset=utf-8",
  "cache-control": "public, max-age=300",
}

export function scriptResponse() {
  return new Response(browserScript, { headers })
}

export function replayScriptResponse() {
  return new Response(replayScript, { headers })
}
