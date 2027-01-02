import { describe, it, expect } from 'vitest'
import { en, fr, es } from './i18n/dictionaries'
import {
  CHECKED_TTL_DAYS,
  helpSectionsFor,
  parseChecked,
  serializeChecked,
  showsInsulinSteps,
} from './refillHelp'

const ids = (insulin: boolean) =>
  helpSectionsFor(insulin).flatMap((s) => s.steps.map((step) => step.id))

describe('showsInsulinSteps', () => {
  it('is true for insulin and false for a known non-insulin supply', () => {
    expect(showsInsulinSteps('insulin')).toBe(true)
    expect(showsInsulinSteps('cgm_sensor')).toBe(false)
  })

  it('keeps the insulin steps when the category is not known', () => {
    // Older supplies have no stored category. Hiding emergency insulin options
    // from someone who needs them is worse than showing a sensor user extras.
    for (const c of [null, undefined, '', ' ', 'unknown', 'other']) {
      expect(showsInsulinSteps(c)).toBe(true)
    }
  })
})

describe('helpSectionsFor', () => {
  it('runs pharmacy, doctor, insurer, then bridge supply', () => {
    for (const insulin of [true, false]) {
      expect(helpSectionsFor(insulin).map((s) => s.id)).toEqual([
        'pharmacy', 'doctor', 'insurer', 'bridge',
      ])
    }
  })

  it('never sends a sensor or pod user to an insulin program', () => {
    const other = ids(false)
    for (const id of ['getInsulin', 'makers', 'copayCap', 'statePrograms', 'humanInsulin', 'maxDailyDose']) {
      expect(ids(true)).toContain(id)
      expect(other).not.toContain(id)
    }
  })

  it('gives every step a unique id, since checks are saved by id', () => {
    for (const insulin of [true, false]) {
      expect(new Set(ids(insulin)).size).toBe(ids(insulin).length)
    }
  })

  it('leaves no section empty', () => {
    for (const s of helpSectionsFor(false)) expect(s.steps.length).toBeGreaterThan(0)
  })

  it('only links out over https and only dials full US numbers', () => {
    for (const step of helpSectionsFor(true).flatMap((s) => s.steps)) {
      for (const l of step.links ?? []) expect(l.href).toMatch(/^https:\/\//)
      for (const p of step.phones ?? []) expect(p.number).toMatch(/^\d{3}-\d{3}-\d{4}$/)
    }
  })

  it('puts human insulin last, with a clinician before any dose, in every language', () => {
    expect(ids(true).at(-1)).toBe('humanInsulin')
    expect(en['refillHelp.humanInsulin']).toMatch(/clinician before/i)
    expect(fr['refillHelp.humanInsulin']).toMatch(/professionnel de santé avant/i)
    expect(es['refillHelp.humanInsulin']).toMatch(/profesional de la salud antes/i)
  })
})

describe('state programs', () => {
  it('does not send anyone to the Maine program, repealed 2027-01-01', () => {
    for (const dict of [en, fr, es]) {
      expect(dict['refillHelp.statePrograms']).toMatch(/Minnesota/)
      expect(dict['refillHelp.statePrograms']).toMatch(/Colorado/)
      expect(dict['refillHelp.statePrograms']).not.toMatch(/Maine/)
    }
  })
})

describe('saved checks', () => {
  const now = new Date('2026-12-29T12:00:00Z')

  it('round-trips', () => {
    const raw = serializeChecked(new Set(['askReason', 'samples']), now)
    expect([...parseChecked(raw, now)].sort()).toEqual(['askReason', 'samples'])
  })

  it('drops checks from an earlier refill problem', () => {
    // Ticks left over from last season would read as calls already made.
    const raw = serializeChecked(new Set(['askReason']), now)
    const later = new Date(now.getTime() + (CHECKED_TTL_DAYS + 1) * 86400000)
    expect(parseChecked(raw, later).size).toBe(0)
  })

  it('treats missing or damaged storage as nothing checked', () => {
    for (const raw of [null, '', 'nope', '{}', '[]', 'null', '{"ids":"x","at":1}']) {
      expect(parseChecked(raw, now).size).toBe(0)
    }
  })
})
