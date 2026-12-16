import { useEffect } from 'react'
import { ArrowLeft } from 'lucide-react'

const REPO_URL = 'https://github.com/LucasInstra/blank-editor'
const LAST_UPDATED = 'December 15, 2026'

const linkClass =
  'font-medium text-blue-600 underline decoration-blue-600/30 underline-offset-2 transition-colors hover:decoration-blue-600 dark:text-blue-400 dark:decoration-blue-400/30 dark:hover:decoration-blue-400'
const navLinkClass =
  'text-sm font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
const activeNavLinkClass = 'text-zinc-900 dark:text-zinc-100'
const paragraphClass = 'mb-3 text-[15px] leading-7 text-zinc-700 dark:text-zinc-300'
const listClass =
  'mb-3 list-disc space-y-1.5 pl-5 text-[15px] leading-7 text-zinc-700 marker:text-zinc-400 dark:text-zinc-300 dark:marker:text-zinc-500'
const sectionTitleClass =
  'mb-3 mt-9 text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50'

const PAGES = {
  privacy: {
    title: 'Privacy Policy',
    path: '/privacy',
    description:
      'How Padly handles your pages, account information, cookies and public share links.',
  },
  terms: {
    title: 'Terms of Service',
    path: '/terms',
    description: 'The rules for using Padly, your local-first writing app and optional cloud sync.',
  },
}

/**
 * Follow the saved Padly theme ("light", "dark" or "system") on standalone
 * pages, and react to system theme changes while the choice is "system".
 */
function usePadlyTheme() {
  useEffect(() => {
    const root = document.documentElement
    const media =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null
    const apply = () => {
      let theme = null
      try {
        theme = window.localStorage.getItem('blank-editor-theme')
      } catch {
        // Storage may be unavailable; fall back to the system preference.
      }
      const dark =
        theme === 'dark' || ((!theme || theme === 'system') && Boolean(media?.matches))
      root.classList.toggle('dark', dark)
    }
    apply()
    media?.addEventListener?.('change', apply)
    return () => media?.removeEventListener?.('change', apply)
  }, [])
}

function Section({ title, children }) {
  return (
    <section>
      <h2 className={sectionTitleClass}>{title}</h2>
      {children}
    </section>
  )
}

function RepoLink() {
  return (
    <a href={REPO_URL} target="_blank" rel="noreferrer" className={linkClass}>
      project repository
    </a>
  )
}

function PrivacyContent() {
  return (
    <>
      <p className={paragraphClass}>
        Padly is a local-first writing app available at{' '}
        <a href="https://padly.pages.dev" className={linkClass}>
          padly.pages.dev
        </a>
        . You can write without an account, and in that mode your pages stay in your browser. This
        policy explains what is stored on your device and what is processed when you choose to sign
        in for optional cloud sync and public share links.
      </p>

      <Section title="What stays on your device">
        <p className={paragraphClass}>
          Pages (including text and images), preferences, and version history or snapshots are
          stored in your browser using IndexedDB, with localStorage as a fallback. This data is not
          sent to Padly unless you sign in. It stays in your browser until you delete the pages,
          clear Padly&apos;s site data in your browser, or uninstall the app.
        </p>
      </Section>

      <Section title="Information we process when you sign in">
        <p className={paragraphClass}>
          Signing in is optional and is only needed for cloud sync and public share links. You can
          sign in with GitHub, Google, or request a one-time email code.
        </p>
        <ul className={listClass}>
          <li>
            <span className="font-medium text-zinc-900 dark:text-zinc-100">Third-party sign-in:</span>{' '}
            when you sign in with GitHub or Google, that provider shares basic account
            information with Padly, such as your account identifier, username or display name, email
            address if provided, and avatar URL. Padly does not receive your password for those
            services.
          </li>
          <li>
            <span className="font-medium text-zinc-900 dark:text-zinc-100">Email code sign-in:</span>{' '}
            if you sign in by email, your email address is used to send a 6-digit code through
            Resend or Brevo. The code is stored only as a hash with an expiry (10 minutes) and a
            limit on verification attempts (5 attempts).
          </li>
          <li>
            <span className="font-medium text-zinc-900 dark:text-zinc-100">Cloud data:</span> when
            you are signed in, your account record, session record, synced pages, deletion
            tombstones, and any public share copies are stored in the Cloudflare D1 database
            operated for Padly.
          </li>
        </ul>
        <p className={paragraphClass}>
          Accounts that share a verified email use the same synced library. Your use of GitHub or
          Google sign-in is also governed by that provider&apos;s own privacy policy.
        </p>
      </Section>

      <Section title="Cloud sync and public share links">
        <p className={paragraphClass}>
          When signed in, pages are synced across your devices and deletions are recorded as
          tombstones so they propagate to your other devices. If you publish a page, it becomes
          readable by anyone who has its link at <code>/s/&lt;slug&gt;</code> until you unpublish it
          or delete the page. Do not publish content you want to keep private.
        </p>
      </Section>

      <Section title="Cookies and local storage">
        <ul className={listClass}>
          <li>
            <span className="font-medium text-zinc-900 dark:text-zinc-100">Session cookie:</span>{' '}
            <code>be_session</code> is an httpOnly, SameSite=Lax cookie used only to keep you
            signed in. It lasts up to 30 days and is removed when you sign out.
          </li>
          <li>
            <span className="font-medium text-zinc-900 dark:text-zinc-100">Sign-in state cookie:</span>{' '}
            a short-lived <code>be_oauth</code> or <code>be_oauth_google</code> cookie is used during
            third-party sign-in to protect the sign-in flow and return you to the right page.
          </li>
          <li>
            <span className="font-medium text-zinc-900 dark:text-zinc-100">Browser storage:</span>{' '}
            IndexedDB and localStorage hold your pages, preferences, snapshots, and theme choice.
          </li>
        </ul>
        <p className={paragraphClass}>
          Padly does not use advertising cookies, analytics, or cross-site tracking.
        </p>
      </Section>

      <Section title="Third-party services">
        <p className={paragraphClass}>
          Padly relies on a small number of providers to operate:
        </p>
        <ul className={listClass}>
          <li>Cloudflare Pages and Cloudflare D1 for hosting the app and storing synced data.</li>
          <li>GitHub and Google for optional sign-in you choose to use.</li>
          <li>Resend or Brevo for delivering email sign-in codes.</li>
          <li>
            Google Fonts for loading the app&apos;s typefaces. Like any web request, this shares
            your IP address and browser request details with Google.
          </li>
        </ul>
        <p className={paragraphClass}>
          Padly does not show ads, run analytics, or sell your personal information.
        </p>
      </Section>

      <Section title="How information is used">
        <p className={paragraphClass}>
          Information is used to provide sign-in, sync your pages across devices, publish and serve
          share links you create, keep the service secure and working, and respond to requests you
          send us. Padly&apos;s use of information received from Google APIs adheres to the Google
          API Services User Data Policy, including the Limited Use requirements.
        </p>
      </Section>

      <Section title="Retention and deletion">
        <ul className={listClass}>
          <li>
            <span className="font-medium text-zinc-900 dark:text-zinc-100">Local data:</span> kept
            in your browser until you delete it in the app or clear site data.
          </li>
          <li>
            <span className="font-medium text-zinc-900 dark:text-zinc-100">Account and cloud data:</span>{' '}
            kept while you use cloud sync. Signing out ends your session and removes the session
            cookie; your local pages remain on your device.
          </li>
          <li>
            <span className="font-medium text-zinc-900 dark:text-zinc-100">Pages and shares:</span>{' '}
            you can delete all local pages and unpublish or delete pages from the app. Deleting a
            page while signed in syncs the deletion to your other devices and removes its public
            share link.
          </li>
          <li>
            <span className="font-medium text-zinc-900 dark:text-zinc-100">Deletion requests:</span>{' '}
            to request deletion of your cloud account or synced data, contact the site owner through
            the <RepoLink />.
          </li>
        </ul>
      </Section>

      <Section title="Security">
        <p className={paragraphClass}>
          Padly uses httpOnly session cookies, stores session tokens and email codes as hashes, and
          limits email code attempts and expiry. No method of storage or transmission is completely
          secure, so please keep backups of anything important using the app&apos;s export options.
        </p>
      </Section>

      <Section title="Children">
        <p className={paragraphClass}>
          Padly is not directed to children under 13, and we do not knowingly collect personal
          information from children under 13. If you believe a child has provided personal
          information, contact the site owner through the <RepoLink /> so it can be removed.
        </p>
      </Section>

      <Section title="Changes to this policy">
        <p className={paragraphClass}>
          This policy may be updated as Padly changes. The revised version will be posted on this
          page with a new &quot;last updated&quot; date. Material changes will be made clear on this
          page.
        </p>
      </Section>

      <Section title="Contact">
        <p className={paragraphClass}>
          Padly is a project maintained through its{' '}
          <a href={REPO_URL} target="_blank" rel="noreferrer" className={linkClass}>
            public repository
          </a>
          . For privacy questions or data requests, contact the site owner through the project
          repository.
        </p>
      </Section>
    </>
  )
}

function TermsContent() {
  return (
    <>
      <p className={paragraphClass}>
        These Terms of Service govern your use of Padly at{' '}
        <a href="https://padly.pages.dev" className={linkClass}>
          padly.pages.dev
        </a>
        , a local-first writing app with optional cloud sync and public share links.
      </p>

      <Section title="Acceptance of these terms">
        <p className={paragraphClass}>
          By using Padly, you agree to these terms. If you do not agree, do not use the service. If
          you use Padly on behalf of an organization, you confirm you are allowed to accept these
          terms for it.
        </p>
      </Section>

      <Section title="The service">
        <p className={paragraphClass}>
          Padly lets you write, edit, organize, and export pages in your browser. By default,
          everything is stored locally on your device. Optional sign-in adds cloud sync across
          devices and read-only public share links. Padly is provided as-is and may change, add,
          or remove features at any time. Some features depend on third-party providers and may not
          always be available.
        </p>
      </Section>

      <Section title="Your content">
        <p className={paragraphClass}>
          You keep ownership of the content you create in Padly. You are responsible for your
          content and for having the rights needed to store, sync, or publish it. Keep your own
          backups of anything important using the app&apos;s export options; local data can be lost
          if you clear your browser storage or stop using the device.
        </p>
      </Section>

      <Section title="Accounts and third-party sign-in">
        <ul className={listClass}>
          <li>
            Sign-in is optional and available through GitHub, Google, or an email code.
            You are responsible for activity under your account and for keeping access to your
            sign-in provider secure.
          </li>
          <li>
            Your use of a third-party sign-in provider is also subject to that provider&apos;s
            terms. Padly does not control those services.
          </li>
          <li>
            You can sign out at any time from the Account screen and delete all local pages there.
            To request deletion of cloud account data, contact the site owner through the{' '}
            <RepoLink />.
          </li>
        </ul>
      </Section>

      <Section title="Acceptable use">
        <p className={paragraphClass}>You agree not to:</p>
        <ul className={listClass}>
          <li>use Padly for unlawful purposes or to infringe the rights of others;</li>
          <li>
            upload, post, or share content that is illegal, abusive, malicious, or violates
            others&apos; privacy;
          </li>
          <li>
            try to access other users&apos; accounts, pages, or data, or probe, disrupt, or overload
            the service or its providers;
          </li>
          <li>
            use automated means to abuse sign-in, email codes, sync, or share links, or bypass
            security or usage limits.
          </li>
        </ul>
        <p className={paragraphClass}>
          We may remove content or restrict access when reasonably needed to prevent abuse or
          protect the service or others.
        </p>
      </Section>

      <Section title="Public share links">
        <p className={paragraphClass}>
          When you publish a page, its content is readable by anyone who has the link until you
          unpublish it or delete the page. You are responsible for what you publish and for removing
          a share when it is no longer appropriate. Do not publish secrets, passwords, or other
          sensitive information. Published content may be cached or copied by third parties once
          viewed.
        </p>
      </Section>

      <Section title="Availability and no warranty">
        <p className={paragraphClass}>
          Padly is provided &quot;as is&quot; and &quot;as available&quot;, without warranties of
          any kind, whether express or implied, including fitness for a particular purpose,
          accuracy, or uninterrupted or error-free operation. Cloud sync, share links, and sign-in
          are conveniences and should not be relied on as your only copy of important content.
        </p>
      </Section>

      <Section title="Limitation of liability">
        <p className={paragraphClass}>
          To the fullest extent permitted by law, the site owner and contributors are not liable
          for any indirect, incidental, special, or consequential damages, or for any loss of data,
          content, profits, or goodwill arising from your use of or inability to use Padly. Nothing
          in these terms limits rights you have under consumer laws that cannot be waived.
        </p>
      </Section>

      <Section title="Ending use">
        <p className={paragraphClass}>
          You may stop using Padly at any time and delete your local pages from the Account screen
          or by clearing site data in your browser. You can also unpublish any share links you
          created.
        </p>
      </Section>

      <Section title="Changes to these terms">
        <p className={paragraphClass}>
          These terms may be updated as Padly changes. The revised version will be posted on this
          page with a new &quot;last updated&quot; date. Continuing to use Padly after changes take
          effect means you accept the updated terms.
        </p>
      </Section>

      <Section title="Contact">
        <p className={paragraphClass}>
          For questions about these terms, contact the site owner through the{' '}
          <a href={REPO_URL} target="_blank" rel="noreferrer" className={linkClass}>
            project repository
          </a>
          .
        </p>
      </Section>
    </>
  )
}

export default function LegalPage({ page }) {
  const config = PAGES[page] || PAGES.privacy

  usePadlyTheme()

  useEffect(() => {
    document.title = `${config.title} · Padly`
  }, [config.title])

  return (
    <div className="min-h-screen break-words bg-[#fbfaf8] text-zinc-800 antialiased dark:bg-zinc-900 dark:text-zinc-200">
      <main className="mx-auto w-full max-w-[760px] px-5 pb-16 pt-8 sm:px-8 sm:pb-24 sm:pt-14">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 sm:mb-10">
          <a
            href="/"
            className="inline-flex shrink-0 items-center gap-2 text-sm font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Padly
          </a>
          <nav aria-label="Legal pages" className="flex items-center gap-4">
            <a
              href="/privacy"
              aria-current={config.path === '/privacy' ? 'page' : undefined}
              className={`${navLinkClass} ${config.path === '/privacy' ? activeNavLinkClass : ''}`}
            >
              Privacy
            </a>
            <a
              href="/terms"
              aria-current={config.path === '/terms' ? 'page' : undefined}
              className={`${navLinkClass} ${config.path === '/terms' ? activeNavLinkClass : ''}`}
            >
              Terms
            </a>
          </nav>
        </header>

        <article>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-4xl">
            {config.title}
          </h1>
          <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
            Last updated: <time dateTime="2026-12-15">{LAST_UPDATED}</time>
          </p>
          <p className="mt-6 text-base leading-7 text-zinc-600 dark:text-zinc-400">
            {config.description}
          </p>
          <div className="mt-8">
            {config.path === '/privacy' ? <PrivacyContent /> : <TermsContent />}
          </div>
        </article>

        <footer className="mt-14 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-zinc-200 pt-6 text-sm dark:border-zinc-800">
          <a href="/" className={linkClass}>
            Back to Padly
          </a>
          <a
            href="/privacy"
            aria-current={config.path === '/privacy' ? 'page' : undefined}
            className={navLinkClass}
          >
            Privacy Policy
          </a>
          <a
            href="/terms"
            aria-current={config.path === '/terms' ? 'page' : undefined}
            className={navLinkClass}
          >
            Terms of Service
          </a>
        </footer>
      </main>
    </div>
  )
}
