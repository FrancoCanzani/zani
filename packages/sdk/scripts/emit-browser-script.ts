const source = await Bun.file(
  new URL("../dist/zani.js", import.meta.url)
).text()

const moduleSource = `export const browserScript = ${JSON.stringify(source)}
`

await Bun.write(
  new URL("../dist/browser-script.js", import.meta.url),
  moduleSource
)
await Bun.write(
  new URL("../dist/browser-script.d.ts", import.meta.url),
  "export declare const browserScript: string\n"
)

console.log("wrote dist/browser-script.js")
