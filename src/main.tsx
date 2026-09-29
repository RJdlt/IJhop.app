import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { I18nProvider } from './i18n/i18n'
import { ErrorBoundary } from './components/ErrorBoundary'

/**
 * Routes: /admin (dashboard), /privacy (privacyverklaring),
 * /partner/<slug> (kassascherm van een Pontdeal-partner), verder de app.
 *
 * Alles behalve de klok laadt apart. Het dashboard is het grootste bestand van
 * het hele project en zat in de bundel van iedereen die alleen wil weten
 * wanneer de pont gaat. Diegene staat op een steiger in de wind op 4G; die
 * hoort niet te wachten op een grafiekenpagina die hij nooit opent.
 *
 * De keuze valt hier, buiten React, op het pad. Er is dus nooit meer dan één
 * van de drie nodig en de rest wordt niet eens opgehaald.
 */
const path = window.location.pathname.replace(/\/+$/, '')
const isAdminRoute = path === '/admin' || path === '/admin/join'
const isPrivacy = path === '/privacy'
const isPartner = /^\/partner\/[^/]+$/.test(path)

const Admin = lazy(() => import('./admin/Admin').then((m) => ({ default: m.Admin })))
const Privacy = lazy(() => import('./pages/Privacy').then((m) => ({ default: m.Privacy })))
const Partner = lazy(() => import('./partner/Partner').then((m) => ({ default: m.Partner })))

/** Even niets, in plaats van een spinner die bij een snelle verbinding alleen
 *  maar flikkert. Deze schermen laden in een fractie van een seconde. */
const Wachten = <div className="min-h-[100dvh] bg-slate-50" />

const nevenpagina = isAdminRoute ? <Admin /> : isPartner ? <Partner /> : isPrivacy ? <Privacy /> : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {nevenpagina ? (
        <Suspense fallback={Wachten}>{nevenpagina}</Suspense>
      ) : (
        <I18nProvider>
          <App />
        </I18nProvider>
      )}
    </ErrorBoundary>
  </StrictMode>,
)
