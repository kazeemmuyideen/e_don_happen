import { Link } from "react-router-dom";
import Logo from "./Logo.jsx";

const YEAR = new Date().getFullYear();

const COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "Features", to: "/#features" },
      { label: "How it works", to: "/#how-it-works" },
      { label: "FAQ", to: "/#faq" },
    ],
  },
  {
    title: "Get started",
    links: [
      { label: "Join free", to: "/register" },
      { label: "Log in", to: "/login" },
      { label: "Contact", href: "mailto:hello@edonhappen.app" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy policy", to: "/privacy" },
      { label: "Terms of service", to: "/terms" },
      { label: "Safety notice", to: "/#faq" },
    ],
  },
];

export default function Footer() {
  return (
    <footer className="bg-ink text-white">
      <div className="container-app py-14">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <Logo className="brightness-0 invert" />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/60">
              Community reports from your street, market and commute. Starting in
              Lagos, ready for every state in Nigeria.
            </p>
            <a
              href="mailto:hello@edonhappen.app"
              className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-sm font-semibold text-white/80 transition hover:border-primary hover:text-primary"
            >
              hello@edonhappen.app
            </a>
          </div>

          {COLUMNS.map((column) => (
            <div key={column.title}>
              <h3 className="text-sm font-semibold uppercase tracking-wider text-white/90">
                {column.title}
              </h3>
              <ul className="mt-4 space-y-3">
                {column.links.map((link) => (
                  <li key={link.label}>
                    {link.to ? (
                      <Link
                        to={link.to}
                        className="text-sm text-white/60 transition hover:text-primary"
                      >
                        {link.label}
                      </Link>
                    ) : (
                      <a
                        href={link.href}
                        className="text-sm text-white/60 transition hover:text-primary"
                      >
                        {link.label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 text-sm text-white/50 sm:flex-row">
          <p>© {YEAR} E don happen. All rights reserved.</p>
          <p>
            Made with <span className="text-primary">♥</span> for people at the
            same place
          </p>
        </div>
      </div>
    </footer>
  );
}
