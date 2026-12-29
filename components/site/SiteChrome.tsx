"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Header, Brand, Footer } from "@/components/Layout";
import NavNotice from "@/components/site/NavNotice";
import { AccountArea } from "@/components/AccountArea";
import siteConfig from "@/lib/site-config.json";
import { uiStringsFor, type UiStrings } from "@/lib/ui-strings";

// The site's own chrome: one header row (brand, nav, menu drawer) and a footer
// that lists every page, grouped as the config writes them. Header and Footer
// already mount <SiteEvents />.

export type ChromeProps = {
  config?: typeof siteConfig;
  currentPath?: string;
  language?: "en";
};

function isCurrent(currentPath: string | undefined, href: string): boolean {
  if (!currentPath) return false;
  const a = currentPath.replace(/\/+$/, "") || "/";
  const b = href.replace(/\/+$/, "") || "/";
  return a === b || (a !== "/" && a.startsWith(b + "/"));
}

const link = (href: string, label: string, current: boolean): ReactNode => (
  <a key={href} href={href} aria-current={current ? "page" : undefined}>
    {label}
  </a>
);

export function SiteHeader({ config = siteConfig, currentPath, language = "en" }: ChromeProps) {
  const t = uiStringsFor(language) as UiStrings;
  // aria-current must follow the live route, not a prop each page has to pass.
  const pathname = usePathname();
  const activePath = pathname ?? currentPath;
  const links = (config.nav ?? []).map((item) =>
    link(item.href, item.label, isCurrent(activePath, item.href)),
  );
  const brand = (
    <Brand
      name={config.brandName}
      logo={config.brandLogo ? <img src={config.brandLogo} alt="" width={28} height={28} /> : undefined}
      href="/"
    />
  );
  return (
    <>
      <a className="ss-skip" href="#main">
        {t.skipToContent}
      </a>
      <Header brand={brand} links={links} menuLabel={t.menuOpen} actions={<AccountArea />} />
      <NavNotice />
    </>
  );
}

export function SiteFooter({ config = siteConfig, currentPath, language = "en" }: ChromeProps) {
  const t = uiStringsFor(language) as UiStrings;
  const note = config.footerNote ?? t.footerSmallprint;
  return (
    <Footer smallprint={note}>
      {(config.footerGroups ?? []).map((group) => (
        <nav key={group.title} aria-label={group.title}>
          <p>
            <strong>{group.title}</strong>
          </p>
          <ul>
            {group.links.map((item) => (
              <li key={item.href}>
                {link(item.href, item.label, isCurrent(currentPath, item.href))}
              </li>
            ))}
          </ul>
        </nav>
      ))}
    </Footer>
  );
}
