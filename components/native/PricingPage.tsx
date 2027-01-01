// Pricing: the period switch and the plan cards first — one Pro card and one
// Studio card per billing period, the shared plan never rendered twice —
// then the two-number comparison beside its prose with the checked date, the
// plan questions, and one closing action back to the compressor. Checkout is
// not live, so no card shows a buy control: each carries the Coming soon
// note in its action slot instead, and the callout under the page head says
// so plainly.
import type { ReactNode } from "react";
import { Faq, inline, PlanCard, Plans, Section } from "../Layout";
import { SiteFooter, SiteHeader, SiteSkipLink } from "../site/SiteChrome";
import {
  resolveHref,
  type PageContent,
  type PageSection,
  type PageTable,
  type Route,
  type SiteConfig,
} from "../../lib/content";
import { formatMessage, uiStringsFor, type UiStrings } from "../../lib/ui-strings";

type PageProps = { route: Route; content: PageContent; config: SiteConfig };

/** The tiers' numbers are the pricing contract's; the words come from the
 *  string table so every surface (cards, comparison, /api/pay/plan) states
 *  them identically. Pro is the recommended tier. */
const PRO_LIMITS = { size: "4096 MB", batch: "10" };
const STUDIO_LIMITS = { size: "8192 MB", batch: "50" };

function features(t: UiStrings, limits: { size: string; batch: string }): string[] {
  return [
    formatMessage(t.planFeatFile, { size: limits.size }),
    formatMessage(t.planFeatBatch, { count: limits.batch }),
    t.planFeatPresets,
  ];
}

function tableAside(table: PageTable, t: UiStrings) {
  return (
    <figure className="hx-table-aside">
      <div className="ss-scroll">
        <table>
          {table.caption ? <caption>{table.caption}</caption> : null}
          <thead>
            <tr>
              {table.columns.map((column, i) => (
                <th key={`col-${i}`} scope="col" className={i > 0 ? "is-num" : undefined}>
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row) => (
              <tr key={row.cells.join(" · ")}>
                {row.cells.map((cell, i) => (
                  <td key={`cell-${i}`} className={i > 0 ? "is-num" : undefined}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.lastCheckedAt ? (
        <figcaption className="hx-checked">{formatMessage(t.lastChecked, { date: table.lastCheckedAt })}</figcaption>
      ) : null}
    </figure>
  );
}

export default function PricingPage({ route, content, config }: PageProps) {
  const t = uiStringsFor(config.language);

  // Sections render in the content array's order; the branch picks how each
  // one is composed, from what it carries — a table, or four plan items.
  const renderSection = (section: PageSection): ReactNode => {
    if (section.table) {
      return (
        <Section key={section.id} id={section.id} title={section.title} lead={section.body || undefined} aside={tableAside(section.table, t)} />
      );
    }
    if (section.items?.length === 4) {
      return (
        <Section key={section.id} id={section.id} title={section.title} lead={section.body || undefined}>
          <Plans
            periods={{ month: t.planPeriodMonth, year: t.planPeriodYear, label: t.planPeriodLegend }}
            defaultPeriod="month"
          >
            <PlanCard
              name="Pro"
              price="$5"
              period={t.planPerMonth}
              terms={t.planTermsMonth}
              features={features(t, PRO_LIMITS)}
              billing="month"
              featured
            >
              <p className="ss-plan-cta-note">{t.planComingSoon}</p>
            </PlanCard>
            <PlanCard
              name="Studio"
              price="$15"
              period={t.planPerMonth}
              terms={t.planTermsMonth}
              features={features(t, STUDIO_LIMITS)}
              billing="month"
            >
              <p className="ss-plan-cta-note">{t.planComingSoon}</p>
            </PlanCard>
            <PlanCard
              name="Pro"
              price="$50"
              period={t.planPerYear}
              terms={formatMessage(t.planTermsYear, { monthly: "$4.17", yearly: "$50" })}
              features={features(t, PRO_LIMITS)}
              billing="year"
              featured
            >
              <p className="ss-plan-cta-note">{t.planComingSoon}</p>
            </PlanCard>
            <PlanCard
              name="Studio"
              price="$150"
              period={t.planPerYear}
              terms={formatMessage(t.planTermsYear, { monthly: "$12.50", yearly: "$150" })}
              features={features(t, STUDIO_LIMITS)}
              billing="year"
            >
              <p className="ss-plan-cta-note">{t.planComingSoon}</p>
            </PlanCard>
          </Plans>
        </Section>
      );
    }
    return <Section key={section.id} id={section.id} title={section.title} lead={section.body || undefined} />;
  };

  return (
    <>
      <SiteSkipLink language={config.language} />
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <header className="ss-page-head">
          <div className="ss-container">
            <h1>{content.h1}</h1>
            {route.lastModified ? (
              <p className="ss-doc-date">
                {formatMessage(t.lastUpdated, { date: "" })}
                <time dateTime={route.lastModified}>{route.lastModified}</time>
              </p>
            ) : null}
            <div className="ss-page-intro">{inline(content.heroText)}</div>
            <p className="ss-callout" role="note">
              {t.pricingSoonNote}
            </p>
          </div>
        </header>
        {content.sections.map((section) => renderSection(section))}
        {content.faq?.length ? (
          <Section id="questions" title={t.faqTitle}>
            <Faq items={content.faq} />
          </Section>
        ) : null}
        <Section band id="closing">
          <div className="ss-closing">
            <a className="ss-closing-action" href={resolveHref("/", config.routes)}>
              {t.closingToTool}
            </a>
          </div>
        </Section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
