import type { AccountBrief } from './brief'
import type { Business } from './business'
import { CUSTOM_INDUSTRY } from './schema'

/** Reading and filling the business and brief forms, shared by the customer's pages and the admin's. */

/** Field values as typed, echoed back so a form with errors keeps them. */
export type BusinessFormValues = Record<string, string>

export type BusinessFormState = { errors: Record<string, string>; values: BusinessFormValues } | null

const FIELDS = ['name', 'aliases', 'website', 'otherDomains', 'industry', 'customIndustry', 'service', 'city', 'state'] as const

export function readBusinessForm(formData: FormData): BusinessFormValues {
  return Object.fromEntries(FIELDS.map((f) => [f, String(formData.get(f) ?? '')]))
}

/** Starting values for the business form: blank, or the saved business. */
export function businessFormValues(owned: Business | null, panels: { slug: string }[]): BusinessFormValues {
  if (!owned) return Object.fromEntries(FIELDS.map((f) => [f, '']))
  return {
    name: owned.name,
    aliases: owned.aliases.join('\n'),
    website: owned.domain,
    otherDomains: owned.otherDomains.join('\n'),
    // A panel that has since been switched off shows as unchosen, so they pick again.
    industry: owned.panelSlug ? (panels.some((p) => p.slug === owned.panelSlug) ? owned.panelSlug : '') : CUSTOM_INDUSTRY,
    customIndustry: owned.customIndustry,
    service: owned.service,
    city: owned.city,
    state: owned.state,
  }
}

/** What was entered, sent back with errors so the form keeps it (React resets a form after its action). */
export type BriefFormValues = {
  offerings: string[]
  addedOfferings: string
  buyers: string[]
  addedBuyers: string
  scope: string
  places: string
  notes: string
  answers: { question: string; answer: string }[]
}

export type BriefFormState = { errors: Record<string, string>; values: BriefFormValues } | null

export function readBriefForm(formData: FormData): BriefFormValues {
  const answers = formData.getAll('gapAnswer')
  return {
    offerings: formData.getAll('offerings').map(String),
    addedOfferings: String(formData.get('addedOfferings') ?? ''),
    buyers: formData.getAll('buyers').map(String),
    addedBuyers: String(formData.get('addedBuyers') ?? ''),
    scope: String(formData.get('scope') ?? ''),
    places: String(formData.get('places') ?? ''),
    notes: String(formData.get('notes') ?? ''),
    // Paired fields: each question rides along with its answer box.
    answers: formData.getAll('gapQuestion').map((question, i) => ({ question: String(question), answer: String(answers[i] ?? '') })),
  }
}

/** Starting values for the brief form: everything found, or what was confirmed before. */
export function briefFormProps(
  brief: NonNullable<AccountBrief['brief']>,
  confirmed: AccountBrief['confirmed'],
  isConfirmed: boolean
) {
  const known = new Set(brief.offerings.map((o) => o.name))
  const knownBuyers = new Set(brief.buyers.map((b) => b.type))
  return {
    offerings: brief.offerings.map((o) => ({ ...o, checked: confirmed ? confirmed.offerings.includes(o.name) : true })),
    addedOfferings: (confirmed?.offerings ?? []).filter((o) => !known.has(o)).join('\n'),
    notOffered: brief.notOffered,
    buyers: brief.buyers.map((b) => ({
      name: b.type,
      detail: b.detail,
      sources: b.sources,
      checked: confirmed ? confirmed.buyers.includes(b.type) : true,
    })),
    addedBuyers: (confirmed?.buyers ?? []).filter((b) => !knownBuyers.has(b)).join('\n'),
    scope: confirmed?.scope ?? brief.serviceArea.scope,
    places: (confirmed?.places ?? brief.serviceArea.places).join('\n'),
    gaps: brief.gaps,
    answers: Object.fromEntries((confirmed?.answers ?? []).map((a) => [a.question, a.answer])),
    notes: confirmed?.notes ?? '',
    confirmed: isConfirmed,
  }
}
