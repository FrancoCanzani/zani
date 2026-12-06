const source = await Bun.file(
  new URL("../dist/zani.js", import.meta.url)
).text()
const replaySource = await Bun.file(
  new URL("../dist/zani-replay.js", import.meta.url)
).text()

const moduleSource = `export const browserScript = ${JSON.stringify(source)}
export const replayScript = ${JSON.stringify(replaySource)}
`

await Bun.write(
  new URL("../dist/browser-script.js", import.meta.url),
  moduleSource
)
await Bun.write(
  new URL("../dist/browser-script.d.ts", import.meta.url),
  "export declare const browserScript: string\nexport declare const replayScript: string\n"
)

console.log("wrote dist/browser-script.js")
