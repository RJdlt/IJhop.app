import { useI18n } from '../i18n/i18n'
import { timetable } from '../lib/schedule'

export function Footer() {
  const { t, lang } = useI18n()
  const updated = new Date(timetable.generated).toLocaleDateString(lang === 'nl' ? 'nl-NL' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  return (
    <footer className="space-y-2 pb-2 pt-2 text-center text-xs text-slate-400">
      <p>{t.scheduleNote}</p>
      <p>
        {t.dataSource} · {t.lastUpdated} {updated}
      </p>
      <p>
        {t.rainSource}:{' '}
        <a
          href="https://www.buienradar.nl"
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2"
        >
          Buienradar.nl
        </a>
      </p>
      <p className="inline-flex items-center gap-1.5">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        {t.offlineReady}
      </p>
      {/* Versie van deze build. De commit-hash is wat een melding bruikbaar
          maakt ("ik zie X op 4f2a1c9"); de bouwtijd staat erbij omdat die voor
          een mens sneller te plaatsen is. */}
      <p className="text-[10px] text-slate-400 dark:text-slate-600">
        versie {__APP_VERSION__} · {__BUILD_ID__}
      </p>
    </footer>
  )
}
