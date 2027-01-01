// The home page, ported from the approved comp: one compact title line, then
// the budget-bench tool deck owning the first screen; the approved sections
// follow in content order (cards for the worked cases with the ordered steps
// under them, the settings table beside its explainer row, one diagnosis per
// card, the FAQ), and a single closing action that returns to the tool. No
// banner, no modal, nothing above the tool but its title line.
import type { ReactNode } from "react";
import { Cards, Faq, HeroTool, inline, Points, Section } from "../Layout";
import { SiteFooter, SiteHeader, SiteSkipLink } from "../site/SiteChrome";
import {
  resolveHref,
  type PageContent,
  type PageSection,
  type Route,
  type SiteConfig,
} from "../../lib/content";
import { formatMessage, uiStringsFor } from "../../lib/ui-strings";
import Mp4Compressor from "./Mp4Compressor";

type PageProps = { route: Route; content: PageContent; config: SiteConfig };

const isBare = (section: PageSection) =>
  !section.items?.length && !section.steps?.length && !section.table && !section.image && !section.video;

function CardItem({ title, body }: { title: string; body: string }) {
  return (
    <article className="ss-card">
      <h3>{title}</h3>
      <p>{inline(body)}</p>
    </article>
  );
}

export default function HomePage({ route, content, config }: PageProps) {
  const t = uiStringsFor(config.language);

  // The FAQ list renders inside the last prose-only section, wherever the
  // array puts it — the order stays the content array's, never an id lookup.
  const bareIndexes = content.sections.map((section, index) => (isBare(section) ? index : -1)).filter((index) => index >= 0);
  const faqAt = content.faq?.length ? (bareIndexes[bareIndexes.length - 1] ?? -1) : -1;

  const renderSection = (section: PageSection, index: number): ReactNode => {
    const tableAside = section.table ? (
      <figure className="hx-table-aside">
        <div className="ss-scroll">
          <table>
            {section.table.caption ? <caption>{section.table.caption}</caption> : null}
            <thead>
              <tr>
                {section.table.columns.map((column, i) => (
                  <th key={column} scope="col" className={i === 1 ? "is-num" : undefined}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {section.table.rows.map((row) => (
                <tr key={row.cells.join(" · ")}>
                  {row.cells.map((cell, i) => (
                    <td key={i} className={i === 1 ? "is-num" : undefined}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {section.table.lastCheckedAt ? (
          <figcaption className="hx-checked">
            {formatMessage(t.lastChecked, { date: section.table.lastCheckedAt })}
          </figcaption>
        ) : null}
      </figure>
    ) : undefined;

    const children: ReactNode[] = [];
    if (section.items?.length && section.steps?.length) {
      children.push(
        <Cards key="cases">
          {section.items.map((item) => (
            <CardItem key={item.title} title={item.title} body={item.body} />
          ))}
        </Cards>,
        <Points key="steps" ordered items={section.steps} />,
      );
    } else if (section.items?.length && section.table) {
      children.push(
        <Cards key="units">
          {section.items.map((item) => (
            <CardItem key={item.title} title={item.title} body={item.body} />
          ))}
        </Cards>,
      );
    } else if (section.items?.length) {
      children.push(
        section.items.length >= 5 ? (
          <Cards key="cards">
            {section.items.map((item) => (
              <CardItem key={item.title} title={item.title} body={item.body} />
            ))}
          </Cards>
        ) : (
          <Points key="points" items={section.items} />
        ),
      );
    } else if (index === faqAt) {
      children.push(<Faq key="faq" items={content.faq ?? []} />);
    }

    return (
      <Section key={section.id} id={section.id} title={section.title} lead={section.body} aside={tableAside}>
        {children.length > 0 ? children : undefined}
      </Section>
    );
  };

  return (
    <>
      <SiteSkipLink language={config.language} />
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <HeroTool id="tool" title={content.h1} intro={content.heroText}>
          <Mp4Compressor strings={t} />
        </HeroTool>
        {content.ctas.length > 0 ? (
          <p className="hx-cta-row">
            {content.ctas.map((cta) => (
              <a key={cta.href} href={resolveHref(cta.href, config.routes)}>
                {cta.label}
              </a>
            ))}
          </p>
        ) : null}
        {content.sections.map((section, index) => renderSection(section, index))}
        <Section band id="closing">
          <div className="ss-closing">
            <a className="ss-closing-action" href="#tool">
              {t.closingCta}
            </a>
          </div>
        </Section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
