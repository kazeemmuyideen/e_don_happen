import { Link } from 'react-router-dom'
import AccordionItem from '../components/AccordionItem.jsx'
import FeatureCard from '../components/FeatureCard.jsx'
import SafetyNotice from '../components/SafetyNotice.jsx'
import TestimonialCard from '../components/TestimonialCard.jsx'

const STEPS = [
  {
    number: '01',
    title: 'Verify your phone',
    text: 'Join with your name and phone number. No email or password. Verify through WhatsApp or SMS.',
  },
  {
    number: '02',
    title: 'Choose your area',
    text: 'Start with your Lagos LGA, or pick anywhere across Nigeria. Add a postcode only if you want extra precision.',
  },
  {
    number: '03',
    title: 'Follow what matters',
    text: 'See nearby reports, confirm what you witnessed, and get optional alerts for the categories you care about.',
  },
]

const FEATURES = [
  {
    title: 'Lagos first, nationwide ready',
    text: 'Built around Lagos neighbourhoods first, with coverage for all 36 states, the FCT, and 774 LGAs when you need it.',
    icon: <path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11z" />,
  },
  {
    title: 'Built for mobile',
    text: 'Installs like an app, loads fast, and keeps unsent reports on your phone when the network drops.',
    icon: (
      <>
        <rect x="6" y="2" width="12" height="20" rx="2.5" />
        <path d="M11 18.5h2" />
      </>
    ),
  },
  {
    title: 'Neighbours confirm',
    text: 'Residents can confirm or dispute reports. Two independent confirmations mark a report corroborated.',
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18z" />
      </>
    ),
  },
  {
    title: 'Moderators record reasons',
    text: 'Every moderation decision includes a recorded reason and audit trail, so confidence is earned.',
    icon: (
      <>
        <path d="M9 11l3 3L22 4" />
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
      </>
    ),
  },
  {
    title: 'Private by default',
    text: 'Public reports show approximate area-level locations, not your building or phone number.',
    icon: (
      <>
        <rect x="4" y="10" width="16" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </>
    ),
  },
  {
    title: 'No emergency dispatch',
    text: 'E don happen is for community awareness. For emergencies, call 112 immediately.',
    icon: (
      <>
        <path d="M12 3.2 20 7v5.2c0 4.8-3.4 7.8-8 8.8-4.6-1-8-4-8-8.8V7z" />
        <path d="M12 8v4M12 16h.01" />
      </>
    ),
  },
]

const COVERAGE = [
  { value: 'Lagos', label: 'Primary focus' },
  { value: '36 + FCT', label: 'States covered' },
  { value: '774', label: 'Local governments' },
  { value: 'Free', label: 'During beta' },
]

const USE_CASES = [
  {
    title: 'For your street',
    text: 'Power cuts, water interruptions, security concerns and estate notices from people close by.',
    icon: (
      <>
        <path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
      </>
    ),
  },
  {
    title: 'For the market',
    text: 'Fire, flooding, road closures and crowd movements that affect traders and shoppers.',
    icon: (
      <>
        <path d="M4 7h16l-1.5 12.5a1 1 0 0 1-1 .5H6.5a1 1 0 0 1-1-.5z" />
        <path d="M8 7a4 4 0 0 1 8 0" />
      </>
    ),
  },
  {
    title: 'For your commute',
    text: 'Traffic, accidents, weather and transport delays before you leave the house.',
    icon: (
      <>
        <path d="M5 16V9.5L6.7 5h10.6L19 9.5V16" />
        <path d="M3 16h18" />
        <circle cx="7.5" cy="17.5" r="1.5" />
        <circle cx="16.5" cy="17.5" r="1.5" />
      </>
    ),
  },
]

const TESTIMONIALS = [
  {
    quote:
      'I check the feed before I leave for the market. When the road was flooded, neighbours had already posted it.',
    name: 'Adaeze O.',
    role: 'Resident, Lagos Mainland',
    initials: 'AO',
  },
  {
    quote:
      'We confirm each other’s reports, so I know what is real before I panic or reroute my trip.',
    name: 'Chinedu K.',
    role: 'Resident, Ikeja',
    initials: 'CK',
  },
  {
    quote:
      'Simple to post, easy to read. My estate group now shares power and water updates here first.',
    name: 'Funke A.',
    role: 'Community admin, Surulere',
    initials: 'FA',
  },
]

const FAQS = [
  {
    q: 'What is "E don happen"?',
    a: 'A community alert app for Nigeria, starting with Lagos. Verify your phone, choose your area, then follow reports from neighbours around you.',
  },
  {
    q: 'Do I need a NIPOST postcode?',
    a: 'No. State and LGA selection works everywhere. If you know your postcode, add it for a more precise feed. If not, choose your state and LGA and continue.',
  },
  {
    q: 'Is it free to use?',
    a: 'Yes. Resident access is free during beta. Community admins can manage community billing separately.',
  },
  {
    q: 'Who can see my location?',
    a: 'Public reports show an approximate area-level location, never your building or personal phone number. Never include names, private addresses or sensitive details in a report.',
  },
  {
    q: 'Does it replace police, fire or ambulance?',
    a: 'No. E don happen is not an emergency service and does not dispatch responders. For emergencies, call 112 immediately.',
  },
  {
    q: 'Do I need to keep the app open?',
    a: 'The installed app can receive opt-in browser alerts while running in the background. The inbox refreshes while the app is open. Offline reports queue on your device and send when you reconnect.',
  },
]

export default function Landing() {
  return (
    <>
      <section id="hero" className="relative overflow-hidden bg-white">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-32 right-[-10%] size-[28rem] rounded-full bg-primary/15 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute bottom-[-40%] left-[-15%] size-[26rem] rounded-full bg-ink/5 blur-3xl"
        />
        <div className="container-app relative grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-2 lg:py-24">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary-soft px-4 py-1.5 text-xs font-bold text-ink">
              <span className="size-1.5 animate-pulse rounded-full bg-primary" />
              Lagos first · Nationwide ready · Free during beta
            </span>
            <h1 className="mt-5 text-4xl font-black leading-[1.05] tracking-tight text-ink sm:text-5xl lg:text-6xl">
              Something happen for Lagos?
              <br />
              <span className="text-primary-dark">E don happen.</span>
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-ink-soft sm:text-lg">
              Know what neighbours are seeing before you step out. Real-time
              community reports from your street, market, and commute — starting
              in Lagos, with coverage across Nigeria.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register" className="btn-primary">
                Join free
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
              <a href="#how-it-works" className="btn-outline">
                See how it works
              </a>
            </div>
            <div className="mt-7 flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold text-ink-soft">
              <span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-primary" />Phone verified</span>
              <span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-primary" />Approximate locations only</span>
              <span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-primary" />No emergency dispatch</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-sm">
            <div className="rounded-[2rem] border border-ink/10 bg-ink p-3 shadow-2xl shadow-ink/20">
              <div className="rounded-[1.5rem] bg-white">
                <div className="flex items-center justify-between border-b border-ink/10 px-4 py-3">
                  <span className="text-sm font-bold text-ink">E don happen</span>
                  <span className="flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-[10px] font-semibold text-ink">
                    <span className="size-1.5 rounded-full bg-primary" />
                    Lagos Mainland
                  </span>
                </div>
                <div className="space-y-3 p-4">
                  {[
                    { name: 'Tunde B.', text: 'Traffic is building up near the market.', time: 'now', tag: 'Traffic' },
                    { name: 'Amaka N.', text: 'Power just came back on our street.', time: '2m', tag: 'Utilities' },
                    { name: 'Segun A.', text: 'Road blocked after the heavy rain.', time: '9m', tag: 'Weather' },
                  ].map((alert) => (
                    <div key={alert.name} className="rounded-xl border border-ink/10 bg-white p-3 shadow-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-ink">{alert.name}</span>
                        <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-primary-dark">
                          {alert.tag}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-ink-soft">{alert.text}</p>
                      <p className="mt-2 text-[10px] text-ink-soft">{alert.time}</p>
                    </div>
                  ))}
                  <div className="flex items-center gap-2 rounded-xl bg-primary-soft p-3">
                    <span className="grid size-7 place-items-center rounded-full bg-primary text-xs font-black text-ink">
                      !
                    </span>
                    <p className="text-[11px] font-semibold text-ink">
                      3 new reports around your area
                    </p>
                  </div>
                </div>
              </div>
            </div>
            <span className="absolute -right-4 -top-4 rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-ink shadow-lg">
              Preview
            </span>
          </div>
        </div>
        <div className="container-app pb-14 sm:pb-20">
          <SafetyNotice />
        </div>
      </section>

      <section id="how-it-works" className="bg-ink py-16 sm:py-20">
        <div className="container-app">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
              How it works
            </span>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              Start in three simple steps.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-white/60 sm:text-base">
              No long forms. No postcode required. Pick your area and join the
              conversation already happening around you.
            </p>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {STEPS.map((step) => (
              <div
                key={step.number}
                className="relative rounded-2xl border border-white/10 bg-white/5 p-7 transition hover:border-primary/50 hover:bg-white/10"
              >
                <span className="text-4xl font-black text-primary">{step.number}</span>
                <h3 className="mt-4 text-lg font-bold text-white">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/60">{step.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 text-center">
            <Link to="/register" className="btn-primary">
              Create your free account
            </Link>
          </div>
        </div>
      </section>

      <section className="bg-primary-soft py-16 sm:py-20">
        <div className="container-app">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-primary-dark">
              Coverage
            </span>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Lagos first. Ready for the whole country.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-ink-soft sm:text-base">
              Start with your Lagos area, then expand anywhere in Nigeria. State
              and LGA selection works everywhere; postcode lookup adds precision
              where available.
            </p>
          </div>
          <dl className="mt-10 grid gap-4 rounded-3xl bg-white p-6 shadow-lg sm:grid-cols-2 sm:p-8 lg:grid-cols-4">
            {COVERAGE.map((item) => (
              <div key={item.label} className="rounded-2xl border border-ink/10 p-5 text-center">
                <dt className="text-xs font-bold uppercase tracking-wide text-ink-soft">
                  {item.label}
                </dt>
                <dd className="mt-2 text-2xl font-black tracking-tight text-ink sm:text-3xl">
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mx-auto mt-5 max-w-xl text-center text-xs leading-relaxed text-ink-soft">
            Postcode coverage depends on licensed NIPOST data. Where a postcode
            is not available, your state and LGA still work.
          </p>
        </div>
      </section>

      <section id="features" className="bg-white py-16 sm:py-20">
        <div className="container-app">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-primary-dark">
              Why people use it
            </span>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Useful for everyday Nigerian life.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-ink-soft sm:text-base">
              Fast to check, simple to report, and built around trust instead of
              rumours.
            </p>
          </div>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <FeatureCard key={feature.title} title={feature.title} icon={feature.icon}>
                {feature.text}
              </FeatureCard>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white pb-16 sm:pb-20">
        <div className="container-app">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-primary-dark">
              Made for your day
            </span>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              One app, many local moments.
            </h2>
          </div>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {USE_CASES.map((item) => (
              <article
                key={item.title}
                className="group rounded-3xl border border-ink/10 bg-primary-soft/50 p-6 transition hover:-translate-y-1 hover:border-primary/40 hover:bg-primary-soft hover:shadow-lg"
              >
                <span className="grid size-11 place-items-center rounded-xl bg-white text-primary-dark shadow-sm transition group-hover:bg-primary group-hover:text-ink">
                  <svg
                    viewBox="0 0 24 24"
                    className="size-6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden
                  >
                    {item.icon}
                  </svg>
                </span>
                <h3 className="mt-4 text-lg font-bold text-ink">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{item.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white py-16 sm:py-20">
        <div className="container-app">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-primary-dark">
              From the community
            </span>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Neighbours already talking.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-ink-soft sm:text-base">
              Real stories from people using E don happen to stay informed around
              their area.
            </p>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {TESTIMONIALS.map((item) => (
              <TestimonialCard key={item.name} {...item} />
            ))}
          </div>
        </div>
      </section>

      <section id="faq" className="bg-primary-soft/60 py-16 sm:py-20">
        <div className="container-app grid gap-10 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-primary-dark">
              FAQ
            </span>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Questions Nigerians ask first.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-ink-soft">
              Everything you need before you join. Still curious?{' '}
              <a
                href="mailto:hello@edonhappen.app"
                className="font-semibold text-primary-dark underline-offset-4 hover:underline"
              >
                Send us a message
              </a>
              .
            </p>
          </div>
          <div className="border-t border-ink/10">
            {FAQS.map((faq, index) => (
              <AccordionItem key={faq.q} question={faq.q} defaultOpen={index === 0}>
                {faq.a}
              </AccordionItem>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-ink py-16 sm:py-20">
        <div className="container-app text-center">
          <h2 className="mx-auto max-w-2xl text-3xl font-black tracking-tight text-white sm:text-4xl">
            Your area is already talking. Go hear am.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-white/65 sm:text-base">
            Join free during beta and help your neighbours know what is
            happening around them.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/register" className="btn-primary">
              Join free
            </Link>
            <Link to="/login" className="btn border-2 border-white/25 text-white hover:bg-white/10">
              I already have an account
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}
