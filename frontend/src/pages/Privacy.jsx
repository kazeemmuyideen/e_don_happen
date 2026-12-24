import { Link } from 'react-router-dom';

const SECTIONS = [
  {
    title: 'What we collect',
    body: [
      'Your phone number (used only for verification and sign-in), your display name, and the state, LGA, postcode, or approximate coordinates you choose when setting up alerts or publishing a report.',
      'Reports you publish are public at area level. Public reports never show your building address or phone number.',
      'You can choose to post a report anonymously. Other residents then see it without your name; moderators can still see who posted for safety review.',
      'We also keep basic security data such as device identifiers and request logs to prevent abuse.',
    ],
  },
  {
    title: 'How we use it',
    body: [
      'To verify your account, show you nearby reports, send the alerts you opt into, and keep the service secure.',
      'We do not sell your personal data. We do not share your phone number with other residents.',
    ],
  },
  {
    title: 'Location and precision',
    body: [
      'Public reports display an approximate area (state, LGA, or postcode area), never exact coordinates. If you enable browser location for postcode lookup, it is used only to find your area at that moment.',
    ],
  },
  {
    title: 'Storage and retention',
    body: [
      'Your session is stored on your device only while you are signed in. You can delete your account and its data from the account settings page in the dashboard; anonymised records may be kept where moderation history requires it.',
    ],
  },
  {
    title: 'Cookies',
    body: [
      'We do not use advertising cookies. The app stores small amounts of data in your browser (session and saved places) so it works between visits. Clearing site data removes them.',
    ],
  },
  {
    title: 'Contact',
    body: [
      'Questions about your data? Email hello@edonhappen.app and we will respond as soon as we can.',
    ],
  },
];

export default function Privacy() {
  return (
    <section className="bg-primary-soft/40 py-12 sm:py-16">
      <div className="container-app max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary-dark">
          Legal
        </p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
          Privacy policy
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-soft">
          Plain-language summary of what E don happen collects and why. Last
          updated for the current beta release.
        </p>
        <div className="mt-8 space-y-6 rounded-3xl border border-ink/10 bg-white p-6 shadow-sm sm:p-8">
          {SECTIONS.map((section) => (
            <div key={section.title}>
              <h2 className="text-base font-bold">{section.title}</h2>
              {section.body.map((paragraph) => (
                <p
                  key={paragraph}
                  className="mt-2 text-sm leading-relaxed text-ink-soft"
                >
                  {paragraph}
                </p>
              ))}
            </div>
          ))}
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/terms" className="btn-outline">
            Terms of service
          </Link>
          <Link to="/" className="btn-ghost">
            Back to home
          </Link>
        </div>
      </div>
    </section>
  );
}
