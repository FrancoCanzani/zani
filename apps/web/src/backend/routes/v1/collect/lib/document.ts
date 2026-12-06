const aiDiscoveryPathPattern =
  /^\/(?:robots\.txt|llms(?:-full)?\.txt|sitemap(?:[-_][^/]+)?\.xml)(?:$|\?)/i

const assetExtensionPattern =
  /\.(?:js|mjs|cjs|css|map|png|jpe?g|gif|webp|svg|ico|woff2?|ttf|eot|otf|mp4|webm|mp3|wav|pdf|zip|gz|br|json|xml|txt|wasm|avif|heic)(?:$|\?)/i

export function isDocumentPath(path: string): boolean {
  const trimmed = path.trim()
  if (!trimmed || trimmed === "/") return true
  if (aiDiscoveryPathPattern.test(trimmed)) return true
  return !assetExtensionPattern.test(trimmed)
}
