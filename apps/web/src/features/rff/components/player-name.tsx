/** A player's name, linked to their AFL profile (in a new tab) when it's known. */
export function PlayerName({ name, href }: { name: string; href?: string }) {
  if (!href) return name
  return (
    <a
      href={href}
      target='_blank'
      rel='noreferrer'
      title={`${name}'s AFL profile and stats (new tab)`}
      className='rounded-sm underline decoration-muted-foreground/60 decoration-dotted underline-offset-4 hover:decoration-current hover:decoration-solid'
    >
      {name}
    </a>
  )
}
