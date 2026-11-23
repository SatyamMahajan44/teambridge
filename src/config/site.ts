/**
 * Launch-facing facts in one place. Values marked DECISION NEEDED must be set by the operator before a
 * public launch; the policy pages show a visible "not yet set" notice while they are empty.
 */
export const SITE = {
  name: 'TeamBridge',
  tagline: 'Community-built collaboration for FIRST Tech Challenge teams',
  /** Shown in the footer, on policy pages and at sign-up. */
  disclaimer: 'TeamBridge is a community-built, student-led project by UFORCE (Dubai). It is not affiliated with, sponsored by or endorsed by FIRST®.',
  trademark: 'FIRST®, FIRST® Tech Challenge and Gracious Professionalism® are registered trademarks of FIRST (For Inspiration and Recognition of Science and Technology), used here only to describe the program these teams take part in.',
  /** DECISION NEEDED: a monitored address for safety reports, privacy requests and general contact. */
  operatorContactEmail: '',
  /** DECISION NEEDED: the legal person or organisation responsible for the service and its data. */
  operatorName: '',
  /** Version label for the draft policies. Bump when the text changes so accepted versions can be recorded. */
  policyVersion: 'draft-2026-11-23',
} as const

/**
 * FIRST Youth Protection Program contact, as published on FIRST's "Youth Protection Program & Code of
 * Conduct" page (https://www.firstinspires.org/resource-library/youth-protection-policy), checked
 * 2026-11-23. Re-check before launch; FIRST may change it.
 */
export const FIRST_YPP = {
  pageUrl: 'https://www.firstinspires.org/resource-library/youth-protection-policy',
  email: 'safety@firstinspires.org',
  phone: '+1 603 206 2050',
  checkedOn: '2026-11-23',
} as const

export const POLICY_LINKS = [
  { to: '/safety', label: 'Safety & reporting' },
  { to: '/code-of-conduct', label: 'Code of Conduct' },
  { to: '/privacy', label: 'Privacy Policy' },
] as const

export const hasOperatorContact =(): boolean => SITE.operatorContactEmail.trim().length > 0
