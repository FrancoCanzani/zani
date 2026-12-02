export function chunkObjectKey(
  siteId: string,
  recordingId: string,
  seq: number
) {
  return `${siteId}/${recordingId}/${String(seq).padStart(6, "0")}.json.gz`
}

export async function gzipJson(value: unknown): Promise<Uint8Array> {
  const bytes = new TextEncoder().encode(JSON.stringify(value))
  if (typeof CompressionStream === "undefined") return bytes
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

export async function gunzipJson(bytes: ArrayBuffer | Uint8Array): Promise<unknown> {
  const input =
    bytes instanceof Uint8Array
      ? bytes
      : new Uint8Array(bytes)
  const copy = input.buffer.slice(
    input.byteOffset,
    input.byteOffset + input.byteLength
  ) as ArrayBuffer
  const looksGzip = input.length >= 2 && input[0] === 0x1f && input[1] === 0x8b
  if (!looksGzip) {
    return JSON.parse(new TextDecoder().decode(input))
  }
  if (typeof DecompressionStream === "undefined") {
    throw new Error("gzip_unsupported")
  }
  const stream = new Blob([copy])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"))
  const text = await new Response(stream).text()
  return JSON.parse(text)
}
