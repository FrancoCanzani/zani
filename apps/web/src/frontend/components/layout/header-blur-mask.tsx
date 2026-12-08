export function HeaderBlurMask() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 -bottom-5 -z-10 [@media(prefers-reduced-transparency:reduce)]:bottom-0 [@media(prefers-reduced-transparency:reduce)]:bg-background"
    >
      <div className="absolute inset-0 bg-linear-to-b from-background/90 via-background/50 to-transparent [@media(prefers-reduced-transparency:reduce)]:hidden" />
      <div className="absolute inset-0 backdrop-blur-[3px] [mask-image:linear-gradient(to_top,transparent,black_55%)] [-webkit-mask-image:linear-gradient(to_top,transparent,black_55%)] [@media(prefers-reduced-transparency:reduce)]:hidden" />
      <div className="absolute inset-0 backdrop-blur-[10px] [mask-image:linear-gradient(to_top,transparent_45%,black)] [-webkit-mask-image:linear-gradient(to_top,transparent_45%,black)] [@media(prefers-reduced-transparency:reduce)]:hidden" />
    </div>
  )
}
