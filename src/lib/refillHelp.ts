/**
 * What to do when insurance will not cover a refill: the steps behind the
 * refill engine's 'gap' state (src/lib/refill.ts), which can say "you will run
 * out before your refill date" but not what to do about it.
 *
 * US-specific on purpose. The deadlines, programs and phone numbers below are
 * facts about the outside world that go stale without any test failing, so each
 * one carries where it came from. Re-check them when you touch this file.
 * Last checked: 2026-12-29.
 *
 *  - 24h drug exception: 45 CFR 156.122(c)(2). Covers plans that must provide
 *    essential health benefits (individual and small-group), not every plan.
 *  - 72h urgent appeal, external review at the same time: healthcare.gov.
 *  - Medicaid 24h answer and 72-hour emergency supply: 42 USC 1396r-8(d)(5).
 *  - Emergency refill laws: the 18-state list in Pharmacy Times. States differ
 *    on amount and on which drugs count.
 *  - Phone numbers: novocare.com, insulins.lilly.com, and Sanofi's 2025-09-26
 *    press release.
 *  - State 30-day programs: ncsl.org, which may still list Maine. Its program
 *    (32 MRSA 13725) was repealed 2027-01-01, so it is left out. Maine still
 *    allows a pharmacist emergency refill of at least 30 days (32 MRSA
 *    13786-D), with no price cap; the emergencyRefill step covers that.
 *
 * Pure module: no I/O, no React.
 */

import type { TKey } from './i18n/dictionaries'

export interface HelpStep {
  /** Stable id. Checked steps are saved by it, so do not reuse one. */
  id: string
  text: TKey
  /** Omitted = applies to every supply. */
  only?: 'insulin' | 'other'
  links?: { label: string; href: string }[]
  phones?: { label: string; number: string }[]
}

export interface HelpSection {
  id: 'pharmacy' | 'doctor' | 'insurer' | 'bridge'
  title: TKey
  steps: HelpStep[]
}

const SECTIONS: HelpSection[] = [
  {
    id: 'pharmacy',
    title: 'refillHelp.pharmacyTitle',
    steps: [
      { id: 'askReason', text: 'refillHelp.askReason' },
      { id: 'billedDose', text: 'refillHelp.billedDose', only: 'insulin' },
      { id: 'billedQuantity', text: 'refillHelp.billedQuantity', only: 'other' },
      { id: 'correctClaim', text: 'refillHelp.correctClaim' },
      { id: 'override', text: 'refillHelp.override' },
      { id: 'preferredBrand', text: 'refillHelp.preferredBrand' },
    ],
  },
  {
    id: 'doctor',
    title: 'refillHelp.doctorTitle',
    steps: [
      // The component swaps in the user's real days left when it knows them.
      { id: 'sayUrgent', text: 'refillHelp.sayUrgent' },
      { id: 'maxDailyDose', text: 'refillHelp.maxDailyDose', only: 'insulin' },
      { id: 'realUse', text: 'refillHelp.realUse', only: 'other' },
      { id: 'priorAuth', text: 'refillHelp.priorAuth' },
      { id: 'samples', text: 'refillHelp.samples' },
    ],
  },
  {
    id: 'insurer',
    title: 'refillHelp.insurerTitle',
    steps: [
      { id: 'expedited', text: 'refillHelp.expedited' },
      { id: 'deadlines', text: 'refillHelp.deadlines' },
      {
        id: 'externalReview',
        text: 'refillHelp.externalReview',
        links: [{
          label: 'HealthCare.gov',
          href: 'https://www.healthcare.gov/how-do-i-appeal-a-health-insurance-companys-decision/external-review/',
        }],
      },
      { id: 'medicaid', text: 'refillHelp.medicaid' },
      { id: 'inWriting', text: 'refillHelp.inWriting' },
      {
        id: 'escalate',
        text: 'refillHelp.escalate',
        links: [{ label: 'dol.gov/agencies/ebsa', href: 'https://www.dol.gov/agencies/ebsa' }],
      },
    ],
  },
  {
    id: 'bridge',
    title: 'refillHelp.bridgeTitle',
    steps: [
      { id: 'emergencyRefill', text: 'refillHelp.emergencyRefill', only: 'insulin' },
      { id: 'emergencyRefillOther', text: 'refillHelp.emergencyRefillOther', only: 'other' },
      {
        id: 'getInsulin',
        text: 'refillHelp.getInsulin',
        only: 'insulin',
        links: [{ label: 'GetInsulin.org', href: 'https://getinsulin.org/get-urgent-insulin-support/' }],
      },
      {
        id: 'makers',
        text: 'refillHelp.makers',
        only: 'insulin',
        phones: [
          { label: 'Novo Nordisk', number: '844-668-6463' },
          { label: 'Lilly', number: '833-808-1234' },
          { label: 'Sanofi', number: '888-847-4877' },
        ],
      },
      { id: 'copayCap', text: 'refillHelp.copayCap', only: 'insulin' },
      { id: 'statePrograms', text: 'refillHelp.statePrograms', only: 'insulin' },
      // Last on purpose: it acts on a different schedule from modern insulin.
      { id: 'humanInsulin', text: 'refillHelp.humanInsulin', only: 'insulin' },
    ],
  },
]

/** Stored values that mean "we do not know what this is", not a real category. */
const UNKNOWN_CATEGORIES = new Set(['', 'unknown', 'other'])

/**
 * Whether to show the insulin-only steps. An unknown category counts as yes:
 * hiding emergency insulin options from someone who needs them is a far worse
 * mistake than showing a few extra lines to someone who does not.
 */
export function showsInsulinSteps(category: string | null | undefined): boolean {
  const c = (category ?? '').trim()
  return c === 'insulin' || UNKNOWN_CATEGORIES.has(c)
}

export function helpSectionsFor(insulin: boolean): HelpSection[] {
  const skip = insulin ? 'other' : 'insulin'
  return SECTIONS.map((s) => ({ ...s, steps: s.steps.filter((step) => step.only !== skip) }))
}

/** After this long, saved checks belong to an earlier problem and are dropped. */
export const CHECKED_TTL_DAYS = 14

/** Where checked steps live on this device. The value holds step ids and a save
 *  time, never a supply's name or quantity. */
export const checkedKey = (supplyId?: string): string => `t1d-refill-help:${supplyId ?? 'general'}`

export function serializeChecked(ids: Set<string>, now: Date = new Date()): string {
  return JSON.stringify({ ids: [...ids], at: now.getTime() })
}

export function parseChecked(raw: string | null, now: Date = new Date()): Set<string> {
  if (!raw) return new Set()
  try {
    const saved = JSON.parse(raw) as { ids?: unknown; at?: unknown } | null
    if (!saved || !Array.isArray(saved.ids) || typeof saved.at !== 'number') return new Set()
    if (now.getTime() - saved.at > CHECKED_TTL_DAYS * 86400000) return new Set()
    return new Set(saved.ids.filter((id): id is string => typeof id === 'string'))
  } catch {
    return new Set()
  }
}
