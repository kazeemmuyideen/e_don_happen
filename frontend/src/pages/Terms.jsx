import { Link } from 'react-router-dom';

const SECTIONS = [
  {
    title: 'What E don happen is',
    body: [
      'A community observation app. Residents publish what they see, neighbours confirm or dispute reports, and moderators review flagged content. It is not an emergency service and does not dispatch police, fire, or ambulance. For emergencies, call 112.',
    ],
  },
  {
    title: 'Your account',
    body: [
      'You must be able to receive SMS or WhatsApp messages at the phone number you verify. You are responsible for activity on your account. One person, one account — do not impersonate others or create accounts to manipulate votes or reports.',
    ],
  },
  {
    title: 'Reporting rules',
    body: [
      'Post only what you have observed. Do not include names, private addresses, phone numbers, or sensitive personal details. Do not use the platform for harassment, hate speech, incitement, or to spread unverified claims as fact.',
      'Moderators may remove content, label reports, or restrict accounts that break these rules, and they record a reason for every decision.',
    ],
  },
  {
    title: 'Your content',
    body: [
      'You keep ownership of what you publish. You grant E don happen the licence needed to display, moderate, and store it as part of the service. Account deletion removes your personal data as described in the privacy policy.',
    ],
  },
  {
    title: 'Availability',
    body: [
      'The service is provided as a beta. Features may change, and we cannot guarantee uninterrupted availability. To the extent the law allows, we are not liable for decisions you make based on community reports.',
    ],
  },
  {
    title: 'Contact',
    body: [
      'Questions about these terms? Email hello@edonhappen.app.',
    ],
  },
];

export default function Terms() {
  return (
    <section className="bg-primary-soft/40 py-12 sm:py-16">
      <div className="container-app max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary-dark">
          Legal
        </p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
          Terms of service
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-soft">
          The rules for using E don happen during beta. Last updated for the
          current release.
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
          <Link to="/privacy" className="btn-outline">
            Privacy policy
          </Link>
          <Link to="/" className="btn-ghost">
            Back to home
          </Link>
        </div>
      </div>
    </section>
  );
}
