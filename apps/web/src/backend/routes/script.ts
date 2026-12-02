import { browserScript } from "@zani-analytics/sdk/browser-script"

export function scriptResponse() {
  return new Response(browserScript, {
    headers: {
      "content-type": "text/javascript; charset=utf-8",
      "cache-control": "public, max-age=300",
    },
  })
}
