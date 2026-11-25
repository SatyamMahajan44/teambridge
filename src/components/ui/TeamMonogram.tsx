/** A team's initials, used wherever a team appears without a logo. */
export function TeamMonogram({ name, className = 'size-8 text-xs' }: { readonly name: string; readonly className?: string }) {
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-lg bg-inverse font-medium text-on-inverse ${className}`}>
      {initials}
    </span>
  )
}
