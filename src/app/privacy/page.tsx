import type { Metadata } from 'next'
import CookieSettingsButton from '@/components/CookieSettingsButton'
import LegalPageLayout from '@/components/LegalPageLayout'

export const dynamic = 'force-dynamic'

const LAST_UPDATED = '2 January 2027'

export const metadata: Metadata = {
  title: 'Privacy Policy - FIBI',
  description: 'FIBI privacy policy: how we collect, use and protect your data.',
  alternates: { canonical: '/privacy' },
}

export default function PrivacyPage() {
  return (
    <LegalPageLayout title="Privacy Policy" lastUpdated={LAST_UPDATED}>
      <section>
        <h2 className="text-lg font-semibold text-[color:var(--text-primary)] mt-4 mb-2">Who we are</h2>
        <p>
          FIBI is run by UppcyX (&quot;we&quot;, &quot;us&quot;), Hampshire, UK. We are the data controller for the FIBI service at fibi.world.
        </p>
        <p className="mt-3">
          FIBI helps you find days out, weekends and trips worth doing. You can browse Discover, read travel guides, open public boards, save places you find on social media, plan and share trips, and see what a visit may cost.
        </p>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-[color:var(--text-primary)] mt-4 mb-2">GDPR and this privacy statement</h2>
        <p>
          If you are in the United Kingdom or the European Economic Area, the UK GDPR and the EU General Data Protection Regulation (GDPR) apply. This privacy statement explains how we collect, use, store and protect your personal data and what rights you have. We process your data only where we have a lawful basis and in line with applicable data protection law.
        </p>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-[color:var(--text-primary)] mt-4 mb-2">What data we collect</h2>
        <ul className="list-disc pl-5 space-y-2">
          <li><strong>Account data:</strong> your email address and, if you use one, a password stored in hashed form. If you sign in with Google, we receive your email address and basic profile details from Google.</li>
          <li><strong>Saved places and trips:</strong> places you save from Discover, guides or social media, your trips, shared links, comments, and anything you add (names, notes, links, screenshots).</li>
          <li><strong>Boards:</strong> if you publish a board, anyone with the link can see its name, description and places. If you submit a board to our public collections and we approve it, it may be listed for everyone.</li>
          <li><strong>Discover and cost estimates:</strong> the searches you make and the details you enter to estimate costs, such as a starting postcode or town, the number of adults, children&apos;s ages, how you travel and vehicle fuel details. You can save these to your account as a travel profile.</li>
          <li><strong>Travel guides:</strong> if you accept analytics and sign up after reading a guide, we record which guide led to your sign-up.</li>
          <li><strong>Suggestions and reports:</strong> places or corrections you suggest and issues you report, linked to your account. A credit name is shown only if you choose to show one.</li>
          <li><strong>Board claim requests:</strong> the name, email address, handle and message you send when you ask to claim a board. We use these to review the request and contact you.</li>
          <li><strong>Mailing list:</strong> the email address you give us when you join our updates list, and whether you are still subscribed.</li>
          <li><strong>Email activity:</strong> whether an email we sent you was delivered, bounced, marked as spam, opened or clicked. Our email provider records opens with a small, invisible image in the email, and records clicks when a link is followed. We keep a record of this alongside the email address it was sent to.</li>
          <li><strong>Push notifications:</strong> if you turn them on, the subscription details your browser creates and your browser type, so we can send notifications to that device.</li>
          <li><strong>AI-enriched details:</strong> when we fill in details for a link you save, we process that link and its public page content.</li>
          <li><strong>Technical and analytics data:</strong> IP addresses and device information used to run and protect the service. If you accept analytics, we also collect usage data through Google Analytics and record which campaign link first brought you to FIBI.</li>
        </ul>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-[color:var(--text-primary)] mt-4 mb-2">How we use your data</h2>
        <p>
          We use your data to provide the FIBI service (finding and saving places, planning and sharing trips, maps, and cost estimates), to review suggestions and board claims, to send you account-related emails (e.g. password reset, email confirmation) and, if you have opted in, product updates and tips by email or push notification (you can withdraw this at any time). We use email activity to check that our emails arrive, to stop sending product updates after an email bounces or is marked as spam, and to understand which of our emails are useful. We also use data to maintain security and prevent abuse, to count visits with Vercel Web Analytics, and, if you accept analytics, to understand how FIBI is used and how people find it.
        </p>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-[color:var(--text-primary)] mt-4 mb-2">Lawful basis (GDPR Art. 6)</h2>
        <p className="mb-2">We process your personal data only where we have a lawful basis:</p>
        <ul className="list-disc pl-5 space-y-2">
          <li><strong>Contract (Art. 6(1)(b)):</strong> account creation, providing the service, account-related emails (e.g. confirmation, password reset).</li>
          <li><strong>Legitimate interests (Art. 6(1)(f)):</strong> security, preventing abuse, keeping email delivery working and stopping product emails after a bounce or spam complaint, improving the service, counting visits with Vercel Web Analytics, necessary technical processing (e.g. cookies for login).</li>
          <li><strong>Consent (Art. 6(1)(a)):</strong> marketing and product-update emails. You give consent when you tick the optional box at signup, or when you join the updates mailing list with your email; you can withdraw it anytime (e.g. via unsubscribe or by contacting us). Consent also covers Google Analytics, campaign-source and guide cookies, which you can change with Cookie settings, and push notifications, which you can turn off in your settings or browser.</li>
        </ul>
        <p className="mt-3">
          We retain your data for as long as your account is active and as long as needed to comply with legal obligations. After account deletion, we remove or anonymise your data within a reasonable period except where we must keep it for law or disputes.
        </p>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-[color:var(--text-primary)] mt-4 mb-2">Sharing your data</h2>
        <p className="mb-2">We use these service providers to run FIBI:</p>
        <ul className="list-disc pl-5 space-y-2">
          <li><strong>Supabase:</strong> database, file storage and sign-in.</li>
          <li><strong>Vercel:</strong> website hosting and visit counts through Vercel Web Analytics.</li>
          <li><strong>Resend:</strong> sending emails and recording whether they were delivered, opened or clicked.</li>
          <li><strong>Google Analytics:</strong> website usage statistics, only if you accept analytics.</li>
          <li><strong>Google Maps and Google Places:</strong> showing maps and looking up places.</li>
          <li><strong>Google sign-in:</strong> if you choose to sign in with Google.</li>
          <li><strong>OpenAI, or Anthropic as a fallback:</strong> filling in details for links you save.</li>
          <li><strong>Browser push services</strong> (such as those run by Google, Apple, Mozilla and Microsoft): delivering push notifications if you turn them on.</li>
          <li><strong>Cloudflare Turnstile:</strong> checking that sign-ups come from people.</li>
          <li><strong>postcodes.io:</strong> looking up UK postcodes and places you enter.</li>
          <li><strong>Meta (Instagram), TikTok and YouTube:</strong> fetching previews of links you save.</li>
          <li><strong>OpenStreetMap:</strong> showing a backup map when Google Maps is unavailable.</li>
        </ul>
        <p className="mt-3">
          We do not sell your personal data. We may disclose data if required by law or to protect our rights and safety.
        </p>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-[color:var(--text-primary)] mt-4 mb-2">Affiliate and partner links</h2>
        <p>
          Some Discover pages may include partner links. If you book through one, FIBI may earn a commission at no extra cost to you. We log each click on a partner link with the link, the experience and the time, without your user ID. Once you leave FIBI, the partner&apos;s own privacy policy applies.
        </p>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-[color:var(--text-primary)] mt-4 mb-2">Cookies and local storage</h2>
        <ul className="list-disc pl-5 space-y-2">
          <li><strong>Essential cookies:</strong> these keep you signed in and return you to the right page after signing in. FIBI needs them to work.</li>
          <li><strong>Vercel Web Analytics:</strong> counts visits, pages and campaign links. It does not set cookies.</li>
          <li><strong>Google Analytics cookies</strong> (_ga and _ga_*): set only after you accept analytics. They help us understand how FIBI is used.</li>
          <li><strong>Campaign-source cookie</strong> (fibi_utm_attr): set only after you accept analytics. It remembers the campaign details in the link that first brought you to FIBI for up to 30 days. If you then sign up, we save those details with your account.</li>
          <li><strong>Guide cookie</strong> (fibi_guide_attr): set only after you accept analytics, when you open a travel guide, and kept for up to 30 days. If you then sign up, we record which guide led to your sign-up.</li>
          <li><strong>Local and session storage:</strong> your cookie choice and preferences such as which trip is selected, your theme, or that you&apos;ve seen the sharing tutorial.</li>
        </ul>
        <p className="mt-3">
          You can change your analytics choice at any time with Cookie settings here or in the footer. Withdrawing consent stops analytics and removes the Google Analytics, campaign-source and guide cookies. You can also control cookies in your browser settings.
        </p>
        <p className="mt-3">
          <CookieSettingsButton className="text-[color:var(--text-link)] underline hover:no-underline" />
        </p>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-[color:var(--text-primary)] mt-4 mb-2">Your rights (GDPR)</h2>
        <p className="mb-2">If UK/EEA GDPR applies to you, you have the following rights in relation to your personal data:</p>
        <ul className="list-disc pl-5 space-y-2">
          <li><strong>Right of access (Art. 15):</strong> request a copy of the personal data we hold about you.</li>
          <li><strong>Right to rectification (Art. 16):</strong> request correction of inaccurate or incomplete data.</li>
          <li><strong>Right to erasure (Art. 17):</strong> request deletion of your data in certain circumstances.</li>
          <li><strong>Right to restrict processing (Art. 18):</strong> request that we limit how we use your data in certain cases.</li>
          <li><strong>Right to data portability (Art. 20):</strong> receive your data in a structured, machine-readable format where applicable.</li>
          <li><strong>Right to object (Art. 21):</strong> object to processing based on legitimate interests; we will stop unless we have compelling grounds to continue.</li>
          <li><strong>Right to withdraw consent:</strong> where we rely on consent (e.g. marketing emails or analytics), you may withdraw it at any time without affecting the lawfulness of processing before withdrawal. Use the unsubscribe link in emails, Cookie settings, or contact us.</li>
          <li><strong>Right to complain:</strong> you may lodge a complaint with a supervisory authority (e.g. the ICO in the UK, or your local data protection authority in the EEA).</li>
        </ul>
        <p className="mt-3">
          To exercise any of these rights or ask questions, contact us at the address below. We will respond within the time required by law (usually one month).
        </p>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-[color:var(--text-primary)] mt-4 mb-2">International transfers</h2>
        <p>
          Our service providers may process data in countries outside your own. We ensure appropriate safeguards (e.g. standard contractual clauses) where required by law.
        </p>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-[color:var(--text-primary)] mt-4 mb-2">Changes to this policy</h2>
        <p>
          We may update this policy from time to time. We will post the updated version on this page and update the &quot;Last updated&quot; date. For material changes we may notify you by email or a notice in the app where required by law.
        </p>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-[color:var(--text-primary)] mt-4 mb-2">Contact and data protection</h2>
        <p>
          For privacy-related questions, to exercise your rights, or to contact us in relation to data protection (including as data controller under GDPR), email us at{' '}
          <a href="mailto:hello@fibi.world" className="text-[color:var(--text-link)] underline hover:no-underline">
            hello@fibi.world
          </a>. We will respond as required by applicable law.
        </p>
        <p className="mt-3">UppcyX, Hampshire, UK</p>
      </section>
    </LegalPageLayout>
  )
}
