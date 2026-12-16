import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n/i18n'
import { track } from '../lib/analytics'
import { buildAppShareUrl, shareOrCopy } from '../lib/share'
import { CheckIcon, ShareIcon } from './icons'

/**
 * Deelt IJhop zelf: één rond knopje in de kop, naast taal en thema. Op een
 * telefoon opent het deelmenu; op desktop wordt de link gekopieerd en wisselt
 * het icoon twee seconden naar een vinkje.
 */
export function ShareAppButton() {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  const onShare = async () => {
    const origin = typeof location !== 'undefined' ? location.origin : 'https://ijhop.app'
    const result = await shareOrCopy({
      title: 'IJhop',
      text: t.shareAppText,
      url: buildAppShareUrl(origin),
    })
    track('share_clicked', { kind: 'app', method: result })
    if (result === 'copied') {
      setCopied(true)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <button
      type="button"
      onClick={onShare}
      aria-label={copied ? t.shareAppCopied : t.shareApp}
      title={copied ? t.shareAppCopied : t.shareApp}
      aria-live="polite"
      className={`grid h-9 w-9 place-items-center rounded-full border bg-white/70 transition hover:bg-white dark:bg-white/5 dark:hover:bg-white/10 ${
        copied
          ? 'border-emerald-300 text-emerald-600 dark:border-emerald-400/40 dark:text-emerald-400'
          : 'border-slate-200 text-slate-700 dark:border-white/10 dark:text-slate-200'
      }`}
    >
      {copied ? <CheckIcon className="h-4.5 w-4.5" /> : <ShareIcon className="h-4.5 w-4.5" />}
    </button>
  )
}
