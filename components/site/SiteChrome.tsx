"use client";
// The site's chrome: one header row (brand, grouped links, plan state) and the
// footer's groups. Every published page is reachable from here; the platform
// paints none of it, so the look lives in globals.css.

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Route } from "@/lib/site-config";
import siteConfig from "@/lib/site-config.json";
import AccountArea from "@/components/AccountArea";
import { uiStringsFor, type UiStrings } from "@/lib/ui-strings";

type ChromeProps = { language?: string };

function navLinks(t: UiStrings) {
  return [
    { href: "/", label: t.navHome, route: "/" as Route },
    { href: "/pricing/", label: t.navPricing, route: "/pricing/" as Route },
    { href: "/contact/", label: t.navContact, route: "/contact/" as Route },
    { href: "/privacy/", label: t.navPrivacy, route: "/privacy/" as Route },
  ];
}

/** The wordmark: a cue band with a line of script crossing it. */
function BrandMark({ label }: { label: string }) {
  return (
    <Link href="/" className="ss-brand" aria-label={label}>
      <svg
        className="ss-brand__mark"
        viewBox="0 0 28 28"
        width="28"
        height="28"
        aria-hidden="true"
        focusable="false"
      >
        <rect x="1" y="6" width="26" height="16" rx="3" className="ss-brand__band" />
        <rect x="4" y="12" width="20" height="4" rx="2" className="ss-brand__line" />
      </svg>
      <span className="ss-brand__name">{siteConfig.brand?.name ?? label}</span>
    </Link>
  );
}

export function SiteHeader({ config, currentPath, language = "en" }: ChromeProps) {
  const t = uiStringsFor(language) as UiStrings;
  const hrefPath = usePathname() || "/";
  const pathname = currentPath ?? hrefPath;
  const [menuOpen, setMenuOpen] = useState(false);
  const links = navLinks(t);

  return (
    <header className="ss-header" data-site-header>
      <div className="ss-header__inner">
        <BrandMark label={t.brandHomeLabel} />

        <nav className="ss-nav" aria-label={t.navPrimary} data-nav-strip>
          {(config.nav ?? []).map((item) => {
            const label =
              item.label ||
              ({
                "/": t.navHome,
                "/pricing/": t.navPricing,
                "/contact/": t.navContact,
                "/privacy/": t.navPrivacy,
              } as Record<string, string>)[item.href] ||
              item.href;
            const active = pathname === item.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className="ss-nav__link"
                aria-current={active ? "page" : undefined}
                data-nav-link
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="ss-header__end">
          <Link href="/pricing/" className="ss-plan-badge" data-plan-badge>
            {t.planBadge}
          </Link>
          <button
            type="button"
            className="ss-menu-button"
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            aria-label={menuOpen ? t.menuClose : t.menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span className="ss-menu-button__bars" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav id="site-menu" className="ss-menu" aria-label={t.navPrimary}>
          <ul>
            {links.map((link) => {
              const active = pathname === link.route || pathname === link.href;
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMenuOpen(false)}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
            <li>
              <AccountArea layout="list" />
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}

type FooterGroup = { title: string; links: { href: string; label: string }[] };

export function SiteFooter({ language = "en" }: ChromeProps) {
  const t = uiStringsFor(language) as UiStrings;
  const groups = (siteConfig.footerGroups ?? []) as FooterGroup[];

  return (
    <footer className="ss-footer" data-site-footer>
      <div className="ss-footer__inner">
        <div className="ss-footer__brand">
          <BrandMark label={t.brandHomeLabel} />
          <p className="ss-footer__note">{siteConfig.footerNote}</p>
        </div>

        {groups.map((group) => (
          <nav className="ss-footer__group" key={group.title} aria-label={group.title}>
            <h2>{group.title}</h2>
            <ul>
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}

        <p className="ss-footer__smallprint">{t.footerSmallprint}</p>
      </div>
    </footer>
  );
}
