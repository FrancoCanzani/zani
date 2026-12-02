import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const source = resolve(root, "../demo/dist")
const target = resolve(root, "public/__playground__/demo")

if (!existsSync(source)) {
  console.warn(
    `[copy-playground-demo] missing ${source}; run apps/demo build first`
  )
  process.exit(0)
}

rmSync(target, { recursive: true, force: true })
mkdirSync(dirname(target), { recursive: true })
cpSync(source, target, { recursive: true })
console.log(`[copy-playground-demo] copied demo → ${target}`)
