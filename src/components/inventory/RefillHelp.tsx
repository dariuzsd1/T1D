'use client'

import { useEffect, useState } from 'react'
import { AlertCircle, ExternalLink, Phone, RotateCcw } from 'lucide-react'
import { BackButton } from '@/components/ui/BackButton'
import { useStore } from '@/lib/store'
import { useInventory } from '@/lib/useInventory'
import { useI18n } from '@/lib/i18n'
import { isRateEstimated } from '@/lib/depletion'
import { rescueLeadsWithExpiry } from '@/lib/rescueItems'
import { assessRefill, refillRuleFrom } from '@/lib/refill'
import {
  checkedKey,
  helpSectionsFor,
  parseChecked,
  serializeChecked,
  showsInsulinSteps,
} from '@/lib/refillHelp'

/**
 * What to do when insurance blocks a refill. The steps live in lib/refillHelp;
 * this adds what the app knows about the supply. Days left are quoted only when
 * they rest on a usage rate the user gave us, because the point of the line is
 * to be read out to a doctor's office.
 */
export function RefillHelp({ supplyId }: { supplyId?: string }) {
  const { t, lang } = useI18n()
  const { inventory } = useStore()
  const { isLoading } = useInventory()
  const [checked, setChecked] = useState<Set<string>>(new Set())

  // localStorage does not exist during SSR, so read it after mount to keep the
  // server and first client render identical (same tradeoff as site-tracker).
  useEffect(() => {
    try {
      setChecked(parseChecked(window.localStorage.getItem(checkedKey(supplyId))))
    } catch { /* storage blocked: the list still works, it just won't be remembered */ }
  }, [supplyId])

  const save = (next: Set<string>) => {
    setChecked(next)
    try {
      if (next.size === 0) window.localStorage.removeItem(checkedKey(supplyId))
      else window.localStorage.setItem(checkedKey(supplyId), serializeChecked(next))
    } catch { /* see above */ }
  }
  const toggle = (id: string) => {
    const next = new Set(checked)
    if (!next.delete(id)) next.add(id)
    save(next)
  }

  const item = supplyId ? inventory.find((p) => p.id === supplyId) : undefined
  const insulin = showsInsulinSteps(item?.category)
  const daysLeft =
    item && !isRateEstimated(item.usageRatePerDay) && !rescueLeadsWithExpiry(item)
      ? item.remainingDays
      : null
  const refill = item && daysLeft !== null
    ? assessRefill(daysLeft, item.lastFilledDate, refillRuleFrom(item))
    : null

  const stepText = (id: string, key: Parameters<typeof t>[0]): string => {
    if (id !== 'sayUrgent' || !item || daysLeft === null) return t(key)
    const vars = { name: item.name, days: daysLeft }
    if (daysLeft <= 0) return t('refillHelp.sayUrgentNone', vars)
    return t(daysLeft === 1 ? 'refillHelp.sayUrgentOne' : 'refillHelp.sayUrgentOther', vars)
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6" aria-busy={isLoading}>
      <BackButton fallbackHref="/dashboard/reorder" />

      <header>
        <h2 className="text-muted text-xs font-semibold uppercase tracking-[0.2em] mb-2">{t('refillHelp.kicker')}</h2>
        <h1 className="text-3xl font-bold tracking-tight text-ink">{t('refillHelp.title')}</h1>
        <p className="text-muted text-sm mt-2 max-w-prose">{t('refillHelp.intro')} {t('refillHelp.scope')}</p>
      </header>

      {insulin && (
        <div role="note" className="flex items-start gap-3 bg-urgent-soft border border-urgent/30 rounded-2xl p-4">
          <AlertCircle className="w-5 h-5 text-urgent shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-sm font-medium text-ink">{t('refillHelp.emergency')}</p>
        </div>
      )}

      {item && (
        <p className="text-sm font-semibold text-ink">
          {refill?.state === 'gap' && refill.eligibleDate
            ? t(refill.shortfallDays === 1 ? 'refillHelp.gapOne' : 'refillHelp.gapOther', {
                name: item.name,
                days: refill.shortfallDays,
                date: new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(refill.eligibleDate),
              })
            : t('refillHelp.forSupply', { name: item.name })}
        </p>
      )}

      {helpSectionsFor(insulin).map((section) => (
        <section key={section.id} aria-labelledby={`help-${section.id}`} className="bg-surface border border-line rounded-3xl overflow-hidden">
          <h3 id={`help-${section.id}`} className="px-5 pt-5 pb-2 text-lg font-semibold text-ink">
            {t(section.title)}
          </h3>
          <ul className="divide-y divide-line">
            {section.steps.map((step) => {
              const inputId = `help-step-${step.id}`
              return (
                <li key={step.id} className="px-5 py-1">
                  <div className="flex items-start gap-3">
                    <input
                      id={inputId}
                      type="checkbox"
                      checked={checked.has(step.id)}
                      onChange={() => toggle(step.id)}
                      className="mt-3 w-5 h-5 accent-primary shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    />
                    <label
                      htmlFor={inputId}
                      className={`flex-1 min-w-0 min-h-[44px] py-2.5 text-base cursor-pointer ${checked.has(step.id) ? 'text-muted line-through' : 'text-ink'}`}
                    >
                      {stepText(step.id, step.text)}
                    </label>
                  </div>
                  {(step.phones || step.links) && (
                    <div className="flex flex-wrap gap-2 pl-8 pb-3">
                      {step.phones?.map((p) => (
                        <a
                          key={p.number}
                          href={`tel:+1${p.number.replace(/-/g, '')}`}
                          aria-label={t('refillHelp.callAria', { name: p.label, number: p.number })}
                          className="inline-flex items-center gap-1.5 min-h-[44px] rounded-xl bg-surface-2 border border-line px-3 text-sm font-semibold text-ink hover:border-primary/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <Phone className="w-4 h-4 text-primary" aria-hidden="true" />
                          {p.label} <span className="tabular-nums text-muted">{p.number}</span>
                        </a>
                      ))}
                      {step.links?.map((l) => (
                        <a
                          key={l.href}
                          href={l.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 min-h-[44px] rounded-xl bg-surface-2 border border-line px-3 text-sm font-semibold text-primary hover:border-primary/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          {l.label}
                          <ExternalLink className="w-4 h-4" aria-hidden="true" />
                        </a>
                      ))}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      {checked.size > 0 && (
        <button
          onClick={() => save(new Set())}
          className="inline-flex items-center gap-1.5 min-h-[44px] rounded-xl bg-surface-2 hover:bg-line border border-line text-ink px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" /> {t('refillHelp.startOver')}
        </button>
      )}
    </div>
  )
}
