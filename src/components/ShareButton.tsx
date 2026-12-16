import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n/i18n'
import { track } from '../lib/analytics'
import { STOPS } from '../lib/schedule'
import { buildShareUrl, fillTemplate, shareOrCopy } from '../lib/share'
import type { StopPair } from '../lib/schedule'

interface ShareButtonProps {
  connection: StopPair
  /** De eerstvolgende vertrektijd (HH:MM), als die er is. */
  depTime?: string
}

/**
 * Deelt de verbinding op het scherm: lijn, richting en de eerstvolgende tijd,
 * met een link die bij de ontvanger dezelfde lijn en richting opent.
 * Eén tik; op desktop wordt het gekopieerd en zegt het knopje dat.
 */
export function ShareButton({ connection, depTime }: ShareButtonProps) {
  const { t } = useI18n()
  const { line, from, to } = connection
  const [state, setState] = useState<'idle' | 'copied'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  const onShare = async () => {
    const origin = typeof location !== 'undefined' ? location.origin : 'https://ijhop.app'
    const text = fillTemplate(depTime ? t.shareText : t.shareTextNoTime, {
      line,
      from: STOPS[from]?.name ?? from,
      to: STOPS[to]?.name ?? to,
      time: depTime ?? '',
    })
    const result = await shareOrCopy({
      title: 'IJhop',
      text,
      url: buildShareUrl(origin, { line, from }),
    })
    track('share_clicked', { kind: 'line', line, method: result })
    if (result === 'copied') {
      setState('copied')
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setState('idle'), 2000)
    }
  }

  return (
    <button
      type="button"
      onClick={onShare}
      aria-live="polite"
      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
        state === 'copied'
          ? 'text-emerald-600 dark:text-emerald-400'
          : 'text-slate-400 hover:bg-slate-50 hover:text-slate-600 dark:hover:bg-white/5 dark:hover:text-slate-300'
      }`}
    >
      {state === 'copied' ? `✓ ${t.shareCopied}` : `↗ ${t.shareAction}`}
    </button>
  )
}
