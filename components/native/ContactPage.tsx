// Contact: the guidance first — what to write about, what this site cannot
// help with — and then the form itself on its own band at the end, because
// the page's copy points to "the form below". The form posts to the Worker's
// contact route and reports every state in place; the visitor's task is the
// last thing on the page, not buried under prose.
import { inline, Points, Section } from "../Layout";
import { SiteFooter, SiteHeader, SiteSkipLink } from "../site/SiteChrome";
import {
  type PageContent,
  type Route,
  type SiteConfig,
} from "../../lib/content";
import { uiStringsFor } from "../../lib/ui-strings";
import ContactForm from "./ContactForm";

type PageProps = { route: Route; content: PageContent; config: SiteConfig };

export default function ContactPage({ route, content, config }: PageProps) {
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
          <Section key={section.id} id={section.id} title={section.title} lead={section.body || undefined}>
            {section.items?.length ? <Points items={section.items} /> : undefined}
          </Section>
        ))}
        <Section band id="write" title={t.formTitle}>
          <ContactForm t={t} />
        </Section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
