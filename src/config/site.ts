/**
 * Facts the site states about itself. The operator name and contact address are optional: while they
 * are empty, the policies name UFORCE and point people to the in-app Report button instead.
 */
export const SITE = {
  name: 'TeamBridge',
  tagline: 'Community-built collaboration for FIRST Tech Challenge teams',
  /** Shown in the footer, on policy pages and at sign-up. */
  disclaimer: 'TeamBridge is a community-built, student-led project by UFORCE (Dubai). It is not affiliated with, sponsored by or endorsed by FIRST®.',
  trademark: 'FIRST®, FIRST® Tech Challenge and Gracious Professionalism® are registered trademarks of FIRST (For Inspiration and Recognition of Science and Technology), used here only to describe the program these teams take part in.',
  /** A monitored address for safety reports, privacy requests and general contact. Optional. */
  operatorContactEmail: '',
  /** The person or organisation legally responsible for the service and its data. Optional. */
  operatorName: '',
  /** Recorded with each account's policy acceptance. Change it, and the date, whenever the policies change. */
  policyVersion: '2026-11-25',
  policyEffectiveDate: '25 November 2026',
} as const

/**
 * FIRST Youth Protection Program contact, as published on FIRST's "Youth Protection Program & Code of
 * Conduct" page (https://www.firstinspires.org/resource-library/youth-protection-policy), checked
 * 2026-11-25. FIRST may change it; re-check it when the policies are next updated.
 */
export const FIRST_YPP = {
  pageUrl: 'https://www.firstinspires.org/resource-library/youth-protection-policy',
  email: 'safety@firstinspires.org',
  phone: '+1 603 206 2050',
  checkedOn: '2026-11-23',
} as const

export const POLICY_LINKS = [
  { to: '/privacy', label: 'Privacy Policy' },
  { to: '/terms', label: 'Terms of Use' },
  { to: '/code-of-conduct', label: 'Code of Conduct' },
  { to: '/safety', label: 'Safety & reporting' },
] as const

export const hasOperatorContact = (): boolean => SITE.operatorContactEmail.trim().length > 0

/** Who is responsible for TeamBridge, as the policies name it. */
export const operatorLabel = (): string => SITE.operatorName.trim() || 'UFORCE, the student-led FIRST Tech Challenge team in Dubai that founded TeamBridge'
