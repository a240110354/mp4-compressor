// About: what this site is, told through its own pipeline. The page head,
// then "How a result is made" — a flow strip drawn from the tool's actual
// stages (choose, set the limit, encode on-device, size check, download)
// beside the prose and its three points — what the tool deliberately does
// not do, who runs it, and one closing action back to the compressor.
import { inline, Points, Section } from "../Layout";
import { SiteFooter, SiteHeader, SiteSkipLink } from "../site/SiteChrome";
import {
  resolveHref,
  type PageContent,
  type Route,
  type SiteConfig,
} from "../../lib/content";
import { uiStringsFor, type UiStrings } from "../../lib/ui-strings";

type PageProps = { route: Route; content: PageContent; config: SiteConfig };

/** The pipeline as the tool really runs it; step 3 is the signature one —
 *  the encode happens on the visitor's own device, which is the whole point
 *  of the site. Pure SVG, palette from the site's tokens, no images. */
function FlowFigure({ t }: { t: UiStrings }) {
  const steps = [t.flowChoose, t.flowLimit, t.flowEncode, t.flowVerify, t.flowDownload];
  return (
    <figure className="ss-flow-fig">
      <svg viewBox="0 0 760 124" role="img" aria-label={t.flowTitle} focusable="false">
        <defs>
          <marker
            id="ss-flow-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M0 0 L10 5 L0 10 z" fill="var(--accent)" />
          </marker>
        </defs>
        {steps.map((label, index) => {
          const x = 12 + index * 152;
          const hot = index === 2;
          return (
            <g key={label}>
              <rect
                x={x}
                y={30}
                width={128}
                height={58}
                rx={12}
                fill={hot ? "var(--accent)" : "var(--surface-alt)"}
                fillOpacity={hot ? 0.14 : 1}
                stroke={hot ? "var(--accent)" : "var(--line)"}
                strokeWidth={1.5}
              />
              <circle
                cx={x + 20}
                cy={30}
                r={13}
                fill={hot ? "var(--accent)" : "var(--surface-alt)"}
                stroke={hot ? "var(--accent)" : "var(--line)"}
                strokeWidth={1.5}
              />
              <text
                x={x + 20}
                y={34.5}
                textAnchor="middle"
                fontSize={12}
                fontWeight={700}
                fill={hot ? "#ffffff" : "var(--ink)"}
              >
                {index + 1}
              </text>
              <text
                x={x + 64}
                y={64}
                textAnchor="middle"
                fontSize={12.5}
                fontWeight={hot ? 600 : 500}
                fill={hot ? "var(--accent)" : "var(--ink)"}
              >
                {label}
              </text>
              {index < steps.length - 1 ? (
                <line
                  x1={x + 131}
                  y1={59}
                  x2={x + 149}
                  y2={59}
                  stroke="var(--accent)"
                  strokeWidth={2}
                  markerEnd="url(#ss-flow-arrow)"
                />
              ) : null}
            </g>
          );
        })}
      </svg>
      <figcaption>{t.flowTitle}</figcaption>
    </figure>
  );
}

export default function AboutPage({ route, content, config }: PageProps) {
  const t = uiStringsFor(config.language);
  return (
    <>
      <SiteSkipLink language={config.language} />
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <header className="ss-page-head">
          <div className="ss-container">
            <h1>{content.h1}</h1>
            <div className="ss-page-intro">{inline(content.heroText)}</div>
          </div>
        </header>
        {content.sections.map((section) => (
          <Section
            key={section.id}
            id={section.id}
            title={section.title}
            lead={section.body || undefined}
            aside={section.id === "how-it-works" ? <FlowFigure t={t} /> : undefined}
          >
            {section.items?.length ? <Points items={section.items} /> : undefined}
          </Section>
        ))}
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
