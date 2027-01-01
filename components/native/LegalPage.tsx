// The shared reader for the policy documents (privacy, terms, refunds and
// cancellation, cookies, refund policy). Each route keeps its own component
// file and renders this one, because the documents read the same way: the
// document head first — kicker, h1, the page's own intro line and the
// document date when the schema carries one — then the sections in the
// content array's order, with the questions attached to the last
// prose-only section. No tool surface, no closing action: a policy page
// ends where its text ends.
import type { ReactNode } from "react";
import { Faq, inline, Points, Section } from "../Layout";
import { SiteFooter, SiteHeader, SiteSkipLink } from "../site/SiteChrome";
import {
  type PageContent,
  type PageSection,
  type Route,
  type SiteConfig,
} from "../../lib/content";
import { formatMessage, uiStringsFor } from "../../lib/ui-strings";

type PageProps = { route: Route; content: PageContent; config: SiteConfig };

const isBare = (section: PageSection) =>
  !section.items?.length && !section.table && !section.image && !section.video;

function docDate(content: PageContent): string | null {
  const schema = content.schema as { "@type"?: unknown; dateModified?: unknown } | undefined;
  const modified = schema?.dateModified;
  return schema?.["@type"] === "WebPage" && typeof modified === "string" ? modified : null;
}

export default function LegalPage({ route, content, config }: PageProps) {
  const t = uiStringsFor(config.language);
  const date = docDate(content);
  const bareIndexes = content.sections
    .map((section, index) => (isBare(section) ? index : -1))
    .filter((index) => index >= 0);
  const faqAt = content.faq?.length ? bareIndexes[bareIndexes.length - 1] ?? -1 : -1;

  return (
    <>
      <SiteSkipLink language={config.language} />
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <header className="ss-page-head">
          <div className="ss-container">
            <p className="ss-kicker">{t.docKicker}</p>
            <h1>{content.h1}</h1>
            {content.heroText ? <div className="ss-page-intro">{inline(content.heroText)}</div> : null}
            {date ? <p className="ss-doc-date">{formatMessage(t.lastChecked, { date })}</p> : null}
          </div>
        </header>
        {content.sections.map((section, index) => {
          const children: ReactNode[] = [];
          if (section.items?.length) children.push(<Points key="points" items={section.items} />);
          if (index === faqAt) children.push(<Faq key="faq" items={content.faq ?? []} />);
          return (
            <Section key={section.id} id={section.id} title={section.title} lead={section.body || undefined}>
              {children.length > 0 ? children : undefined}
            </Section>
          );
        })}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
