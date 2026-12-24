import { Link } from "react-router-dom";
import { useT } from "../i18n/index.jsx";
import Logo from "./Logo.jsx";

const YEAR = new Date().getFullYear();

const COLUMNS = [
  {
    titleKey: "footer.product",
    links: [
      { labelKey: "footer.features", to: "/#features" },
      { labelKey: "footer.howItWorks", to: "/#how-it-works" },
      { labelKey: "footer.faq", to: "/#faq" },
    ],
  },
  {
    titleKey: "footer.getStarted",
    links: [
      { labelKey: "footer.join", to: "/register" },
      { labelKey: "footer.login", to: "/login" },
      { labelKey: "footer.contact", href: "mailto:hello@edonhappen.app" },
    ],
  },
  {
    titleKey: "footer.legal",
    links: [
      { labelKey: "footer.privacy", to: "/privacy" },
      { labelKey: "footer.terms", to: "/terms" },
      { labelKey: "footer.safety", to: "/#faq" },
    ],
  },
];

export default function Footer() {
  const t = useT();
  return (
    <footer className="bg-ink text-white">
      <div className="container-app py-14">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <Logo className="brightness-0 invert" />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/60">
              {t("footer.tagline")}
            </p>
            <a
              href="mailto:hello@edonhappen.app"
              className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-sm font-semibold text-white/80 transition hover:border-primary hover:text-primary"
            >
              hello@edonhappen.app
            </a>
          </div>

          {COLUMNS.map((column) => (
            <div key={column.titleKey}>
              <h3 className="text-sm font-semibold uppercase tracking-wider text-white/90">
                {t(column.titleKey)}
              </h3>
              <ul className="mt-4 space-y-3">
                {column.links.map((link) => (
                  <li key={link.labelKey}>
                    {link.to ? (
                      <Link
                        to={link.to}
                        className="text-sm text-white/60 transition hover:text-primary"
                      >
                        {t(link.labelKey)}
                      </Link>
                    ) : (
                      <a
                        href={link.href}
                        className="text-sm text-white/60 transition hover:text-primary"
                      >
                        {t(link.labelKey)}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 text-sm text-white/50 sm:flex-row">
          <p>© {YEAR} E don happen. {t("footer.rights")}</p>
          <p>{t("footer.madeWith")}</p>
        </div>
      </div>
    </footer>
  );
}
