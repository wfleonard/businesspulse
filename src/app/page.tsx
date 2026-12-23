import { DashboardLink } from '@/components/site/DashboardLink'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { GoogleAnalytics } from '@/components/GoogleAnalytics'
import { SnapshotForm } from '@/components/aeo/SnapshotForm'
import { JsonLd } from '@/components/resources/JsonLd'
import { workerConfig } from '@/lib/aeo/config'
import { appUrl } from '@/lib/aeo/emails'
import { activePanels } from '@/lib/aeo/requests'
import { stateOptions } from '@/lib/aeo/states'
import { organizationJsonLd, SITE_META_DESCRIPTION, websiteJsonLd } from '@/lib/resources/json-ld'

// Reads the panel list and the Turnstile site key at request time, so neither
// is baked into the build.
export const dynamic = 'force-dynamic'

const TITLE = 'BusinessPulse | Free AI search visibility check for your business'

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: TITLE,
    description: SITE_META_DESCRIPTION,
    alternates: { canonical: appUrl('/') },
    openGraph: { title: TITLE, description: SITE_META_DESCRIPTION, url: appUrl('/'), type: 'website' },
  }
}

export default async function Home() {
  const panels = await activePanels()
  const questions = workerConfig().snapshotQuestions

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-12 sm:py-20">
      <div className="grid gap-10 lg:grid-cols-[1fr_26rem] lg:items-start">
        <section>
          <Image
            src="/business-pulse-logo.webp"
            alt="BusinessPulse: AI website optimization"
            width={1135}
            height={853}
            priority
            className="h-auto w-56 sm:w-72"
          />
          <h1 className="mt-6 text-4xl font-bold tracking-tight text-dark sm:text-5xl">
            When buyers ask AI who to hire, does it name you?
          </h1>
          <p className="mt-5 text-lg text-text-secondary">
            Get a free snapshot of how AI search sees your business: which buyer questions cite your
            website, and who gets cited when it doesn&apos;t.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-dark">
            <li>
              <span className="font-semibold">{questions} real buyer questions</span> for your service and
              area, asked to Perplexity.
            </li>
            <li>
              <span className="font-semibold">Where you show up,</span> and the competitors and directories
              cited instead.
            </li>
            <li>
              <span className="font-semibold">Free, no account.</span> Your report link arrives by email in
              a few minutes.
            </li>
          </ul>
        </section>
        <div className="flex flex-col gap-6">
          <Image
            src="/businesspulse-ai-visibility-hero.webp"
            alt="Buyer questions flow through AI search to a list of businesses, with one business cited"
            width={1200}
            height={675}
            sizes="(min-width: 1024px) 26rem, 100vw"
            preload
            className="h-auto w-full rounded-2xl"
          />
          <SnapshotForm
            panels={panels}
            states={stateOptions()}
            turnstileSiteKey={process.env.TURNSTILE_SITE_KEY ?? ''}
          />
        </div>
      </div>
      <footer className="mt-auto flex flex-wrap gap-x-4 gap-y-3 pt-16 text-xs text-text-secondary">
        <Link href="/pulse" className="hover:text-dark">
          Pulse: the full report
        </Link>
        <Link href="/resources" className="hover:text-dark">
          Resources
        </Link>
        <Link href="/privacy" className="hover:text-dark">
          Privacy
        </Link>
        <Link href="/terms" className="hover:text-dark">
          Terms
        </Link>
        <Link href="/login" className="hover:text-dark">
          Sign in
        </Link>
        <DashboardLink className="hover:text-dark" />
        <p className="saxon-credit w-full" style={{ margin: 0, fontSize: '0.85em', opacity: 0.85 }}>
          <a
            href="https://saxonenterprises.net/"
            title="Website design and development by Saxon Enterprises, Tinton Falls, NJ"
            style={{ color: 'inherit', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
              <path d="M11 2 4 17h7z" />
              <path d="M13 5v12h7z" />
              <path d="M3 19h18l-2 3H5z" />
            </svg>
            <span>
              Charted and crewed by <span style={{ textDecoration: 'underline' }}>Saxon Enterprises</span>
            </span>
          </a>
        </p>
      </footer>
      <JsonLd data={organizationJsonLd()} />
      <JsonLd data={websiteJsonLd()} />
      <GoogleAnalytics />
    </main>
  )
}
