"use client";

import { usePathname } from "next/navigation";
import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { Brand, Footer, Header } from "../Layout";

const normalize = (path: string) => (path.length > 1 ? path.replace(/\/+$/, "") : path);

/**
 * The site's shared chrome. Every registered page renders <SiteSkipLink />,
 * <SiteHeader /> and <SiteFooter /> itself — the header and footer mount the
 * platform's SiteEvents once each, and the dark footer band carries its own
 * readable ink (links and focus rings use the footer ink, not the header's).
 * aria-current comes from usePathname, optionally overridden by currentPath.
 * The chrome's own words (skip link, menu) come from lib/ui-strings by key.
 */

export function SiteSkipLink({ language }: { language?: string }) {
  const t = uiStringsFor(language ?? "en");
  return (
    <a className="ss-skip" href="#main">
      {t.skipToContent}
    </a>
  );
}

export function SiteHeader({ config, currentPath }: { config: SiteConfig; currentPath?: string }) {
  const pathname = usePathname();
  const t = uiStringsFor(config.language);
  const active = normalize(currentPath ?? pathname ?? "/");
  const links = config.nav.map((item) => (
    <a
      key={item.href}
      href={item.href}
      aria-current={active === normalize(item.href) ? "page" : undefined}
    >
      {item.label}
    </a>
  ));
  return (
    <Header
      brand={<Brand name={config.brandName} logo={config.brandLogo} />}
      links={links}
      menuLabel={t.menu}
    />
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  return (
    <Footer
      smallprint={
        <>
          <p>{config.footerNote}</p>
          <p>© {config.brandName}</p>
        </>
      }
    >
      {(config.footerGroups ?? []).map((group) => (
        <div className="ss-footer-col" key={group.title}>
          <h2>{group.title}</h2>
          <ul>
            {group.links.map((link) => (
              <li key={link.href}>
                <a href={link.href}>{link.label}</a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Footer>
  );
}
