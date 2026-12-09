const SITE_NAME = 'TeamBridge'

/** First matching prefix wins, so more specific paths come first. */
const TITLES: readonly (readonly [RegExp, string])[] = [
  [/^\/$/, 'Find FTC teams to learn with'],
  [/^\/register\/?$/, 'Register your team'],
  [/^\/signin\/?$/, 'Sign in'],
  [/^\/teams\/[^/]+/, 'Team profile'],
  [/^\/teams\/?$/, 'Discover teams'],
  [/^\/messages/, 'Messages'],
  [/^\/collaborate\/reviews/, 'Design reviews'],
  [/^\/collaborate\/circles/, 'Build Circles'],
  [/^\/collaborate\/follow-ups/, 'Follow-ups'],
  [/^\/collaborate\/parts/, 'Parts Bank'],
  [/^\/collaborate\/letters/, 'Acknowledgement letters'],
  [/^\/collaborate/, 'Collaborate'],
  [/^\/learn\/journey/, 'Team journey'],
  [/^\/learn\/topics/, 'Workshop topics'],
  [/^\/learn/, 'Learn'],
  [/^\/help\/[^/]+/, 'Help request'],
  [/^\/help\/?$/, 'Help Board'],
  [/^\/workshops/, 'Workshops'],
  [/^\/events\//, 'Workshop'],
  [/^\/dashboard/, 'Dashboard'],
  [/^\/digest/, 'Summary'],
  [/^\/preferences/, 'Preferences'],
  [/^\/settings/, 'Team settings'],
  [/^\/organizer/, 'Moderation'],
  [/^\/privacy/, 'Privacy Policy'],
  [/^\/terms/, 'Terms of Use'],
  [/^\/code-of-conduct/, 'Code of Conduct'],
  [/^\/safety/, 'Safety & reporting'],
  [/^\/verify/, 'Verify a letter'],
]

/** The page's name for a route, or null when no page lives there. */
export function pageNameFor(pathname: string): string | null {
  const match = TITLES.find(([pattern]) => pattern.test(pathname))
  return match ? match[1] : null
}

/** Document title for a route. Unknown routes get the "Page not found" title used by the 404 page. */
export function titleFor(pathname: string): string {
  return `${pageNameFor(pathname) ?? 'Page not found'} · ${SITE_NAME}`
}
