export type SubregionId =
  | 'mena'
  | 'sub-saharan-africa'
  | 'south-asia'
  | 'east-asia'
  | 'southeast-asia'
  | 'central-asia'
  | 'europe'
  | 'north-america'
  | 'caribbean-central-america'
  | 'south-america'
  | 'oceania'

export const SUBREGIONS: Readonly<Record<SubregionId, string>> = {
  mena: 'Middle East & North Africa',
  'sub-saharan-africa': 'Sub-Saharan Africa',
  'south-asia': 'South Asia',
  'east-asia': 'East Asia',
  'southeast-asia': 'Southeast Asia',
  'central-asia': 'Central Asia',
  europe: 'Europe',
  'north-america': 'North America',
  'caribbean-central-america': 'Central America & Caribbean',
  'south-america': 'South America',
  oceania: 'Oceania',
}

export interface Country {
  readonly code: string
  readonly name: string
  readonly subregion: SubregionId
  readonly timeZone: string
}

export const COUNTRIES: readonly Country[] = [
  { code: 'AU', name: 'Australia', subregion: 'oceania', timeZone: 'Australia/Brisbane' },
  { code: 'BR', name: 'Brazil', subregion: 'south-america', timeZone: 'America/Sao_Paulo' },
  { code: 'CA', name: 'Canada', subregion: 'north-america', timeZone: 'America/Toronto' },
  { code: 'CL', name: 'Chile', subregion: 'south-america', timeZone: 'America/Santiago' },
  { code: 'CN', name: 'China', subregion: 'east-asia', timeZone: 'Asia/Shanghai' },
  { code: 'CO', name: 'Colombia', subregion: 'south-america', timeZone: 'America/Bogota' },
  { code: 'CY', name: 'Cyprus', subregion: 'europe', timeZone: 'Asia/Nicosia' },
  { code: 'EG', name: 'Egypt', subregion: 'mena', timeZone: 'Africa/Cairo' },
  { code: 'FR', name: 'France', subregion: 'europe', timeZone: 'Europe/Paris' },
  { code: 'DE', name: 'Germany', subregion: 'europe', timeZone: 'Europe/Berlin' },
  { code: 'GH', name: 'Ghana', subregion: 'sub-saharan-africa', timeZone: 'Africa/Accra' },
  { code: 'GR', name: 'Greece', subregion: 'europe', timeZone: 'Europe/Athens' },
  { code: 'IN', name: 'India', subregion: 'south-asia', timeZone: 'Asia/Kolkata' },
  { code: 'ID', name: 'Indonesia', subregion: 'southeast-asia', timeZone: 'Asia/Jakarta' },
  { code: 'IL', name: 'Israel', subregion: 'mena', timeZone: 'Asia/Jerusalem' },
  { code: 'JM', name: 'Jamaica', subregion: 'caribbean-central-america', timeZone: 'America/Jamaica' },
  { code: 'JO', name: 'Jordan', subregion: 'mena', timeZone: 'Asia/Amman' },
  { code: 'KZ', name: 'Kazakhstan', subregion: 'central-asia', timeZone: 'Asia/Almaty' },
  { code: 'KE', name: 'Kenya', subregion: 'sub-saharan-africa', timeZone: 'Africa/Nairobi' },
  { code: 'KR', name: 'South Korea', subregion: 'east-asia', timeZone: 'Asia/Seoul' },
  { code: 'LB', name: 'Lebanon', subregion: 'mena', timeZone: 'Asia/Beirut' },
  { code: 'LY', name: 'Libya', subregion: 'mena', timeZone: 'Africa/Tripoli' },
  { code: 'MX', name: 'Mexico', subregion: 'north-america', timeZone: 'America/Monterrey' },
  { code: 'MA', name: 'Morocco', subregion: 'mena', timeZone: 'Africa/Casablanca' },
  { code: 'NL', name: 'Netherlands', subregion: 'europe', timeZone: 'Europe/Amsterdam' },
  { code: 'NZ', name: 'New Zealand', subregion: 'oceania', timeZone: 'Pacific/Auckland' },
  { code: 'NG', name: 'Nigeria', subregion: 'sub-saharan-africa', timeZone: 'Africa/Lagos' },
  { code: 'OM', name: 'Oman', subregion: 'mena', timeZone: 'Asia/Muscat' },
  { code: 'PK', name: 'Pakistan', subregion: 'south-asia', timeZone: 'Asia/Karachi' },
  { code: 'PH', name: 'Philippines', subregion: 'southeast-asia', timeZone: 'Asia/Manila' },
  { code: 'PL', name: 'Poland', subregion: 'europe', timeZone: 'Europe/Warsaw' },
  { code: 'QA', name: 'Qatar', subregion: 'mena', timeZone: 'Asia/Qatar' },
  { code: 'RO', name: 'Romania', subregion: 'europe', timeZone: 'Europe/Bucharest' },
  { code: 'SA', name: 'Saudi Arabia', subregion: 'mena', timeZone: 'Asia/Riyadh' },
  { code: 'SG', name: 'Singapore', subregion: 'southeast-asia', timeZone: 'Asia/Singapore' },
  { code: 'ZA', name: 'South Africa', subregion: 'sub-saharan-africa', timeZone: 'Africa/Johannesburg' },
  { code: 'ES', name: 'Spain', subregion: 'europe', timeZone: 'Europe/Madrid' },
  { code: 'TW', name: 'Taiwan', subregion: 'east-asia', timeZone: 'Asia/Taipei' },
  { code: 'TH', name: 'Thailand', subregion: 'southeast-asia', timeZone: 'Asia/Bangkok' },
  { code: 'TR', name: 'Türkiye', subregion: 'europe', timeZone: 'Europe/Istanbul' },
  { code: 'AE', name: 'United Arab Emirates', subregion: 'mena', timeZone: 'Asia/Dubai' },
  { code: 'GB', name: 'United Kingdom', subregion: 'europe', timeZone: 'Europe/London' },
  { code: 'US', name: 'United States', subregion: 'north-america', timeZone: 'America/Chicago' },
  { code: 'VN', name: 'Vietnam', subregion: 'southeast-asia', timeZone: 'Asia/Ho_Chi_Minh' },
]

/** Curated time zones offered in forms. Labels use a representative city. */
export const TIME_ZONES: readonly { readonly id: string; readonly label: string }[] = [
  { id: 'Pacific/Honolulu', label: 'Honolulu' },
  { id: 'America/Los_Angeles', label: 'Los Angeles / Vancouver' },
  { id: 'America/Denver', label: 'Denver' },
  { id: 'America/Chicago', label: 'Chicago / Austin' },
  { id: 'America/Monterrey', label: 'Monterrey / Mexico City' },
  { id: 'America/Toronto', label: 'Toronto / Montréal / New York' },
  { id: 'America/Bogota', label: 'Bogotá' },
  { id: 'America/Jamaica', label: 'Kingston' },
  { id: 'America/Santiago', label: 'Santiago' },
  { id: 'America/Sao_Paulo', label: 'São Paulo' },
  { id: 'Europe/London', label: 'London' },
  { id: 'Africa/Casablanca', label: 'Casablanca' },
  { id: 'Africa/Accra', label: 'Accra' },
  { id: 'Africa/Lagos', label: 'Lagos' },
  { id: 'Europe/Madrid', label: 'Madrid / Valencia' },
  { id: 'Europe/Paris', label: 'Paris' },
  { id: 'Europe/Amsterdam', label: 'Amsterdam' },
  { id: 'Europe/Berlin', label: 'Berlin' },
  { id: 'Europe/Warsaw', label: 'Warsaw' },
  { id: 'Africa/Tripoli', label: 'Tripoli' },
  { id: 'Africa/Johannesburg', label: 'Johannesburg' },
  { id: 'Africa/Cairo', label: 'Cairo' },
  { id: 'Europe/Athens', label: 'Athens' },
  { id: 'Europe/Bucharest', label: 'Bucharest / Cluj-Napoca' },
  { id: 'Asia/Nicosia', label: 'Nicosia' },
  { id: 'Asia/Beirut', label: 'Beirut' },
  { id: 'Asia/Jerusalem', label: 'Jerusalem' },
  { id: 'Asia/Amman', label: 'Amman' },
  { id: 'Europe/Istanbul', label: 'Istanbul' },
  { id: 'Africa/Nairobi', label: 'Nairobi' },
  { id: 'Asia/Riyadh', label: 'Riyadh' },
  { id: 'Asia/Qatar', label: 'Doha' },
  { id: 'Asia/Dubai', label: 'Dubai / Abu Dhabi / Sharjah' },
  { id: 'Asia/Muscat', label: 'Muscat' },
  { id: 'Asia/Karachi', label: 'Karachi' },
  { id: 'Asia/Kolkata', label: 'India (Pune / Delhi / Mumbai)' },
  { id: 'Asia/Almaty', label: 'Almaty' },
  { id: 'Asia/Bangkok', label: 'Bangkok' },
  { id: 'Asia/Ho_Chi_Minh', label: 'Ho Chi Minh City' },
  { id: 'Asia/Jakarta', label: 'Jakarta' },
  { id: 'Asia/Singapore', label: 'Singapore' },
  { id: 'Asia/Manila', label: 'Manila' },
  { id: 'Asia/Shanghai', label: 'Shanghai / Beijing' },
  { id: 'Asia/Taipei', label: 'Taipei' },
  { id: 'Asia/Seoul', label: 'Seoul' },
  { id: 'Australia/Brisbane', label: 'Brisbane' },
  { id: 'Australia/Sydney', label: 'Sydney / Melbourne' },
  { id: 'Pacific/Auckland', label: 'Auckland' },
]

export function countryByCode(code: string): Country | undefined {
  return COUNTRIES.find((c) => c.code === code)
}

const REGION_CODES: Readonly<Record<SubregionId, string>> = {
  mena: 'AE BH DZ EG IL IQ IR JO KW LB LY MA OM PS QA SA SY TN YE EH',
  'sub-saharan-africa': 'AO BF BI BJ BW CD CF CG CI CM CV DJ ER ET GA GH GM GN GQ GW KE KM LR LS MG ML MR MU MW MZ NA NE NG RW SC SD SL SN SO SS ST SZ TD TG TZ UG ZA ZM ZW',
  'south-asia': 'AF BD BT IN LK MV NP PK',
  'east-asia': 'CN HK JP KP KR MN MO TW',
  'southeast-asia': 'BN ID KH LA MM MY PH SG TH TL VN',
  'central-asia': 'KZ KG TJ TM UZ',
  europe: 'AD AL AM AT AX AZ BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GE GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SJ SK SM TR UA VA XK',
  'north-america': 'CA US MX BM GL PM',
  'caribbean-central-america': 'AG AI AW BB BL BQ BS BZ CR CU CW DM DO GD GP GT HN HT JM KN KY LC MF MQ MS NI PA PR SV SX TC TT VC VG VI',
  'south-america': 'AR BO BR CL CO EC FK GF GY PE PY SR UY VE',
  oceania: 'AS AU CK FJ FM GU KI MH MP NC NR NU NZ PF PG PN PW SB TK TO TV VU WF WS NF',
}

const REGION_BY_CODE: ReadonlyMap<string, SubregionId> = new Map(
  (Object.entries(REGION_CODES) as [SubregionId, string][]).flatMap(([region, codes]) => codes.split(' ').map((c) => [c, region] as const)),
)

export interface CountryOption {
  readonly code: string
  readonly name: string
}

let displayNames: Intl.DisplayNames | null | undefined
function regionNames(): Intl.DisplayNames | null {
  if (displayNames !== undefined) return displayNames
  try {
    displayNames = new Intl.DisplayNames(['en'], { type: 'region' })
  } catch {
    displayNames = null
  }
  return displayNames
}

export function countryName(code: string): string {
  const curated = countryByCode(code)?.name
  if (curated) return curated
  try {
    const name = regionNames()?.of(code)
    if (name && name !== code) return name
  } catch {
    // Unknown region code: fall through.
  }
  return code
}

/** Every region the platform knows about (not limited to the curated list), alphabetised. */
export function allCountries(): readonly CountryOption[] {
  return [...REGION_BY_CODE.keys()].map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name))
}

export function subregionOf(code: string): SubregionId | undefined {
  return countryByCode(code)?.subregion ?? REGION_BY_CODE.get(code)
}

export function timeZoneLabel(id: string): string {
  return TIME_ZONES.find((t) => t.id === id)?.label ?? id.replace(/_/g, ' ').split('/').pop() ?? id
}

/** Countries that span several zones: offered as suggestions, never chosen silently. */
const MULTI_ZONE: Readonly<Record<string, readonly string[]>> = {
  US: ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu'],
  CA: ['America/Toronto', 'America/Winnipeg', 'America/Edmonton', 'America/Vancouver', 'America/Halifax', 'America/St_Johns'],
  AU: ['Australia/Sydney', 'Australia/Brisbane', 'Australia/Adelaide', 'Australia/Perth', 'Australia/Darwin'],
  BR: ['America/Sao_Paulo', 'America/Manaus', 'America/Fortaleza'],
  MX: ['America/Mexico_City', 'America/Monterrey', 'America/Tijuana'],
  RU: ['Europe/Moscow', 'Asia/Yekaterinburg', 'Asia/Novosibirsk', 'Asia/Vladivostok'],
  ID: ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'],
  CN: ['Asia/Shanghai'],
}

/** Candidate time zones for a country, most likely first. A person must still confirm one. */
export function suggestTimeZones(code: string): readonly string[] {
  const found: string[] = [...(MULTI_ZONE[code] ?? [])]
  const curated = countryByCode(code)?.timeZone
  if (curated) found.push(curated)
  try {
    const locale = new Intl.Locale(`und-${code}`) as Intl.Locale & { getTimeZones?: () => string[]; timeZones?: string[] }
    const zones = typeof locale.getTimeZones === 'function' ? locale.getTimeZones() : locale.timeZones
    if (zones) found.push(...zones)
  } catch {
    // Not supported by this runtime: the curated list above still applies.
  }
  return [...new Set(found)]
}

export interface ZoneOption {
  readonly id: string
  readonly label: string
}

/** Curated labelled zones plus every IANA zone the runtime knows. */
export function allTimeZones(): readonly ZoneOption[] {
  const known = new Map<string, string>(TIME_ZONES.map((z) => [z.id, z.label]))
  try {
    const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone') ?? []
    for (const id of supported) if (!known.has(id)) known.set(id, id.replace(/_/g, ' ').split('/').slice(1).join(' / ') || id)
  } catch {
    // Older runtime: curated list only.
  }
  if (!known.has('UTC')) known.set('UTC', 'UTC')
  return [...known].map(([id, label]) => ({ id, label })).sort((a, b) => a.id.localeCompare(b.id))
}
