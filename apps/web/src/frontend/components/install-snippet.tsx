import { useEffect, useState } from "react"
import { CheckIcon, CopyIcon } from "lucide-react"
import { toast } from "sonner"

import { Segmented } from "@components/segmented"
import { Button } from "@components/ui/button"
import { Switch } from "@components/ui/switch"

type InstallSnippetProps = {
  label: string
  writeKey: string
  note: string
}

type TokenKind = "punct" | "tag" | "attr" | "string"

type Token = {
  kind: TokenKind
  text: string
}

function scriptSource(
  writeKey: string,
  options: { outbound: boolean; replay: boolean }
) {
  const src = `${window.location.origin}/script.js`
  return [
    "<script",
    "  defer",
    `  data-key="${writeKey}"`,
    ...(options.outbound ? ['  data-track-outbound="true"'] : []),
    ...(options.replay ? ['  data-replay="true"'] : []),
    `  src="${src}"`,
    "></script>",
  ].join("\n")
}

function nextSource(
  writeKey: string,
  options: { outbound: boolean; replay: boolean }
) {
  const src = `${window.location.origin}/script.js`
  return [
    "// app/layout.tsx, inside <body>",
    'import Script from "next/script"',
    "",
    "<Script",
    `  data-key="${writeKey}"`,
    ...(options.outbound ? ['  data-track-outbound="true"'] : []),
    ...(options.replay ? ['  data-replay="true"'] : []),
    `  src="${src}"`,
    '  strategy="afterInteractive"',
    "/>",
  ].join("\n")
}

const frameworks = ["html", "nextjs"] as const
type Framework = (typeof frameworks)[number]
const frameworkLabels: Record<Framework, string> = {
  html: "HTML",
  nextjs: "Next.js",
}

export function InstallSnippet({ label, writeKey, note }: InstallSnippetProps) {
  const [framework, setFramework] = useState<Framework>("html")
  const [outbound, setOutbound] = useState(true)
  const [replay, setReplay] = useState(false)

  return (
    <section className="space-y-3 text-sm">
      <div className="space-y-2">
        <h2 className="text-muted-foreground">{label}</h2>
        <WriteKeyLine value={writeKey} />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Segmented
          label="Framework"
          options={frameworks}
          value={framework}
          labels={frameworkLabels}
          onChange={setFramework}
        />
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <Switch
            size="sm"
            checked={outbound}
            onCheckedChange={setOutbound}
          />
          Outbound links
        </label>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <Switch
            size="sm"
            checked={replay}
            onCheckedChange={setReplay}
          />
          Session replay
        </label>
      </div>
      {framework === "html" ? (
        <ScriptBlock
          source={scriptSource(writeKey, { outbound, replay })}
        />
      ) : (
        <PlainBlock
          language="tsx"
          source={nextSource(writeKey, { outbound, replay })}
        />
      )}
      <p className="text-muted-foreground">
        {framework === "html"
          ? "Paste this before the closing body tag. For Vite, Astro, or any static site, it goes in the main HTML file."
          : "Add this once in the root layout so every page records views."}{" "}
        Track signups with{" "}
        <code className="font-mono text-xs">zani.track(&quot;signup&quot;)</code>{" "}
        or a custom event.
      </p>
      <p className="text-muted-foreground">{note}</p>
    </section>
  )
}

const serverRuntimes = [
  "cloudflare",
  "vercel",
  "worker",
  "nextjs",
  "fetch",
] as const
type ServerRuntime = (typeof serverRuntimes)[number]
const serverRuntimeLabels: Record<ServerRuntime, string> = {
  cloudflare: "Cloudflare Logpush",
  vercel: "Vercel Drain",
  worker: "Worker",
  nextjs: "Next.js",
  fetch: "Fetch",
}

const botUserAgentPattern =
  "/gptbot|oai-searchbot|chatgpt-user|oai-operator|claudebot|claude-searchbot|claude-user|anthropic-ai|perplexitybot|perplexity-user|google-extended|google-cloudvertexbot|googlebot|bingbot|applebot|mistralai-user|duckassistbot|amazonbot|amznbot|exabot|xai-searchbot|youbot|kimi|cohere|ccbot|ai2bot|diffbot|bytespider|meta-external/i"

function cloudflareLogpushSource(serverKey: string) {
  const endpoint = `${window.location.origin}/api/v1/collect/logs/cloudflare`
  return [
    "# Cloudflare Dashboard -> Analytics & Logs -> Logpush -> Create a job",
    "# Dataset: HTTP requests (gzip or NDJSON)",
    `# Destination URL:`,
    `${endpoint}?header_x-server-key=${encodeURIComponent(serverKey)}`,
    "",
    "# Recommended fields:",
    "ClientRequestMethod, ClientRequestPath, ClientRequestUserAgent,",
    "ClientIP, EdgeResponseStatus, ClientRequestReferer, EdgeStartTimestamp",
    "# Optional (for Web Bot Auth verification): RequestHeaders",
  ].join("\n")
}

function vercelDrainSource(serverKey: string) {
  const endpoint = `${window.location.origin}/api/v1/collect/logs/vercel`
  return [
    "# Vercel Dashboard -> Project or Team Settings -> Drains -> Add Drain",
    "# Sources: Edge / Static / Function logs",
    "# Delivery Format: NDJSON or JSON",
    `# Endpoint URL:`,
    endpoint,
    "",
    "# Custom Header:",
    `x-server-key: ${serverKey}`,
  ].join("\n")
}

function workerServerSource(serverKey: string, botsOnly: boolean) {
  const endpoint = `${window.location.origin}/api/v1/collect/server`
  return [
    ...(botsOnly ? [`const AI_BOT = ${botUserAgentPattern}`, ""] : []),
    "export default {",
    "  async fetch(request: Request, env: unknown, ctx: ExecutionContext) {",
    "    const response = await fetch(request)",
    '    const ua = request.headers.get("user-agent") ?? ""',
    ...(botsOnly
      ? ["    if (request.method === 'GET' && AI_BOT.test(ua)) {"]
      : [
          "    const accept = request.headers.get('accept') ?? ''",
          "    if (request.method === 'GET' && !accept.includes('text/css')) {",
        ]),
    "      ctx.waitUntil(",
    `        fetch("${endpoint}", {`,
    '          method: "POST",',
    "          headers: {",
    '            "content-type": "application/json",',
    `            "x-server-key": "${serverKey}",`,
    "          },",
    "          body: JSON.stringify({",
    `            type: "${botsOnly ? "crawler" : "page_view"}",`,
    "            status: response.status,",
    "            page: {",
    "              path: new URL(request.url).pathname,",
    '              referrer: request.headers.get("referer") ?? undefined,',
    "            },",
    "            request: {",
    "              userAgent: ua,",
    '              ip: request.headers.get("cf-connecting-ip") ?? undefined,',
    '              signature: request.headers.get("signature") ?? undefined,',
    '              signatureInput: request.headers.get("signature-input") ?? undefined,',
    '              signatureAgent: request.headers.get("signature-agent") ?? undefined,',
    "            },",
    "          }),",
    "        })",
    "      )",
    "    }",
    "    return response",
    "  },",
    "}",
  ].join("\n")
}

function nextMiddlewareServerSource(serverKey: string, botsOnly: boolean) {
  const endpoint = `${window.location.origin}/api/v1/collect/server`
  return [
    "// middleware.ts",
    'import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server"',
    ...(botsOnly ? ["", `const AI_BOT = ${botUserAgentPattern}`] : []),
    "",
    "export function middleware(request: NextRequest, event: NextFetchEvent) {",
    "  const response = NextResponse.next()",
    '  const ua = request.headers.get("user-agent") ?? ""',
    ...(botsOnly ? ["  if (!AI_BOT.test(ua)) return response"] : []),
    "  event.waitUntil(",
    `    fetch("${endpoint}", {`,
    '      method: "POST",',
    "      headers: {",
    '        "content-type": "application/json",',
    `        "x-server-key": "${serverKey}",`,
    "      },",
    "      body: JSON.stringify({",
    `        type: "${botsOnly ? "crawler" : "page_view"}",`,
    "        status: response.status,",
    "        page: {",
    "          path: request.nextUrl.pathname,",
    '          referrer: request.headers.get("referer") ?? undefined,',
    "        },",
    "        request: {",
    "          userAgent: ua,",
    '          ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),',
    '          signature: request.headers.get("signature") ?? undefined,',
    '          signatureInput: request.headers.get("signature-input") ?? undefined,',
    '          signatureAgent: request.headers.get("signature-agent") ?? undefined,',
    "        },",
    "      }),",
    "    })",
    "  )",
    "  return response",
    "}",
    "",
    "export const config = {",
    '  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],',
    "}",
  ].join("\n")
}

function fetchServerSource(serverKey: string) {
  const endpoint = `${window.location.origin}/api/v1/collect/server`
  return [
    `await fetch("${endpoint}", {`,
    '  method: "POST",',
    "  headers: {",
    '    "content-type": "application/json",',
    `    "x-server-key": "${serverKey}",`,
    "  },",
    "  body: JSON.stringify({",
    '    type: "crawler",',
    "    status: res.status,",
    '    page: { path: "/pricing" },',
    "    request: {",
    '      userAgent: req.headers.get("user-agent") ?? "",',
    '      ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),',
    '      signature: req.headers.get("signature") ?? undefined,',
    '      signatureInput: req.headers.get("signature-input") ?? undefined,',
    '      signatureAgent: req.headers.get("signature-agent") ?? undefined,',
    "    },",
    "  }),",
    "})",
  ].join("\n")
}

export function ServerInstallSnippet({
  serverKey,
  note,
}: {
  serverKey: string
  note: string
}) {
  const [runtime, setRuntime] = useState<ServerRuntime>("cloudflare")
  const [botsOnly, setBotsOnly] = useState(true)

  const snippet = (() => {
    switch (runtime) {
      case "cloudflare":
        return { language: "logpush", source: cloudflareLogpushSource(serverKey) }
      case "vercel":
        return { language: "drain", source: vercelDrainSource(serverKey) }
      case "worker":
        return { language: "ts", source: workerServerSource(serverKey, botsOnly) }
      case "nextjs":
        return {
          language: "ts",
          source: nextMiddlewareServerSource(serverKey, botsOnly),
        }
      case "fetch":
        return { language: "ts", source: fetchServerSource(serverKey) }
    }
  })()

  return (
    <section className="space-y-3 text-sm">
      <div className="space-y-2">
        <h3 className="text-muted-foreground">Server key</h3>
        <WriteKeyLine value={serverKey} label="Copy server key" />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Segmented
          label="Server runtime"
          options={serverRuntimes}
          value={runtime}
          labels={serverRuntimeLabels}
          onChange={setRuntime}
        />
        {runtime === "worker" || runtime === "nextjs" ? (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Switch
              size="sm"
              checked={botsOnly}
              onCheckedChange={setBotsOnly}
            />
            Bots only (avoid double-counting humans)
          </label>
        ) : null}
      </div>
      <PlainBlock language={snippet.language} source={snippet.source} />
      <p className="text-muted-foreground">
        {runtime === "cloudflare" || runtime === "vercel" ? (
          <>
            Zero-code edge ingestion. Automatically ignores human browser
            requests so nothing is double-counted with the client script. {note}
          </>
        ) : (
          <>
            Accepts a single event or a batch via{" "}
            <code className="font-mono text-xs">{`{ events: [...] }`}</code> (up
            to 50 per request). {note}
          </>
        )}
      </p>
    </section>
  )
}

function WriteKeyLine({
  value,
  label = "Copy write key",
}: {
  value: string
  label?: string
}) {
  return (
    <div className="flex items-center gap-1">
      <div className="no-scrollbar min-w-0 flex-1 overflow-x-auto py-1 font-mono text-xs">
        <span className="whitespace-nowrap">{value}</span>
      </div>
      <CopyButton value={value} label={label} />
    </div>
  )
}

function ScriptBlock({ source }: { source: string }) {
  return (
    <div className="bg-secondary">
      <div className="flex items-center gap-3 px-3 py-2">
        <span className="text-xs text-muted-foreground">html</span>
        <CopyButton value={source} label="Copy script" className="ml-auto" />
      </div>
      <pre className="no-scrollbar overflow-x-auto px-3 pb-3 font-mono text-xs leading-relaxed">
        <code>
          {highlightHtml(source).map((token, index) => (
            <span key={index} className={tokenClass(token.kind)}>
              {token.text}
            </span>
          ))}
        </code>
      </pre>
    </div>
  )
}

function PlainBlock({
  language,
  source,
}: {
  language: string
  source: string
}) {
  return (
    <div className="bg-secondary">
      <div className="flex items-center gap-3 px-3 py-2">
        <span className="text-xs text-muted-foreground">{language}</span>
        <CopyButton value={source} label="Copy snippet" className="ml-auto" />
      </div>
      <pre className="no-scrollbar overflow-x-auto px-3 pb-3 font-mono text-xs leading-relaxed">
        <code>{source}</code>
      </pre>
    </div>
  )
}

export function CopyButton({
  value,
  label,
  className,
}: {
  value: string
  label: string
  className?: string
}) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) {
      return
    }
    const timeout = window.setTimeout(() => {
      setCopied(false)
    }, 1200)
    return () => {
      window.clearTimeout(timeout)
    }
  }, [copied])

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={copied ? "Copied" : label}
      className={className}
      onClick={() => {
        void navigator.clipboard.writeText(value).then(
          () => {
            setCopied(true)
          },
          () => {
            toast.error("Could not copy.")
          }
        )
      }}
    >
      {copied ? <CheckIcon /> : <CopyIcon />}
    </Button>
  )
}

function tokenClass(kind: TokenKind) {
  switch (kind) {
    case "punct":
      return "text-muted-foreground"
    case "tag":
      return "text-[#cf222e]"
    case "attr":
      return "text-[#953800]"
    case "string":
      return "text-[#0a3069]"
    default: {
      const exhaustive: never = kind
      return exhaustive
    }
  }
}

function highlightHtml(source: string): Token[] {
  const tokens: Token[] = []
  let index = 0

  while (index < source.length) {
    if (source.startsWith("</", index) || source.charAt(index) === "<") {
      const closing = source.startsWith("</", index)
      tokens.push({ kind: "punct", text: closing ? "</" : "<" })
      index += closing ? 2 : 1
      const nameEnd = source.slice(index).search(/[\s>/]/)
      const name =
        nameEnd === -1
          ? source.slice(index)
          : source.slice(index, index + nameEnd)
      if (name.length > 0) {
        tokens.push({ kind: "tag", text: name })
        index += name.length
      }
      while (index < source.length && source.charAt(index) !== ">") {
        const char = source.charAt(index)
        if (char === " " || char === "\n") {
          const start = index
          while (
            index < source.length &&
            (source.charAt(index) === " " || source.charAt(index) === "\n")
          ) {
            index += 1
          }
          tokens.push({ kind: "punct", text: source.slice(start, index) })
          continue
        }
        if (char === '"' || char === "'") {
          const end = source.indexOf(char, index + 1)
          const stop = end === -1 ? source.length : end + 1
          tokens.push({ kind: "string", text: source.slice(index, stop) })
          index = stop
          continue
        }
        if (char === "=") {
          tokens.push({ kind: "punct", text: "=" })
          index += 1
          continue
        }
        const attrEnd = source.slice(index).search(/[\s=>]/)
        const attr =
          attrEnd === -1
            ? source.slice(index)
            : source.slice(index, index + attrEnd)
        if (attr.length === 0) {
          index += 1
          continue
        }
        tokens.push({ kind: "attr", text: attr })
        index += attr.length
      }
      if (source.charAt(index) === ">") {
        tokens.push({ kind: "punct", text: ">" })
        index += 1
      }
      continue
    }

    const next = source.indexOf("<", index)
    const stop = next === -1 ? source.length : next
    tokens.push({ kind: "punct", text: source.slice(index, stop) })
    index = stop
  }

  return tokens
}
