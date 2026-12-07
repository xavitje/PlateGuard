import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { Logo } from '../components/icons';
import { ErrorPage } from '../routes/ErrorPage';
import { DRAFT, LEGAL_DOCS, LEGAL_TITLES, legalText, type LegalDoc } from './docs';

/** A value still to be filled in, such as [KVK-NUMMER], stands out on the page. */
function marked(text: string): ReactNode {
  return text
    .split(/(\[[A-Z][^\]]*\])/)
    .map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : <Fragment key={i}>{part}</Fragment>));
}

/** "## " heading, "- " list item, other lines paragraphs; consecutive list items form one list. */
function render(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let items: string[] = [];
  const flush = () => {
    if (items.length)
      out.push(
        <ul key={out.length} className="my-3 list-disc space-y-1.5 pl-6">
          {items.map((li, i) => (
            <li key={i}>{marked(li)}</li>
          ))}
        </ul>,
      );
    items = [];
  };
  for (const line of text.split('\n')) {
    if (line.startsWith('- ')) {
      items.push(line.slice(2));
      continue;
    }
    flush();
    if (line.startsWith('## '))
      out.push(
        <h2 key={out.length} className="mt-8 mb-2 text-[20px] font-semibold">
          {line.slice(3)}
        </h2>,
      );
    else if (line.trim())
      out.push(
        <p key={out.length} className="my-2">
          {marked(line)}
        </p>,
      );
  }
  flush();
  return out;
}

/** /legal/:doc: terms, data processing agreement, privacy, cookies and disclaimer. */
export function LegalPage() {
  const { t, i18n } = useTranslation();
  const { doc } = useParams();
  if (!LEGAL_DOCS.includes(doc as LegalDoc)) return <ErrorPage />;
  const d = doc as LegalDoc;
  return (
    <div className="min-h-dvh bg-bg text-ink">
      <div className="mx-auto max-w-[760px] px-4 py-6 sm:px-6">
        <Link to="/" className="mb-8 inline-flex" aria-label="PlateGuard">
          <Logo size={32} />
        </Link>
        <h1 className="mb-3 text-[32px] font-bold tracking-[-0.035em]">{LEGAL_TITLES[d]}</h1>
        {DRAFT && (
          <p className="mb-3 rounded-xl bg-mist px-4 py-3 text-[14px]">
            {t('landing:legal.draft')}
          </p>
        )}
        {i18n.language !== 'nl' && (
          <p className="mb-3 rounded-xl bg-mist px-4 py-3 text-[14px]">
            {t('landing:legal.dutchOnly')}
          </p>
        )}
        <article lang="nl" className="text-[15.5px] leading-relaxed">
          {render(legalText(d))}
        </article>
        <LegalLinks className="mt-10 border-t border-line pt-5" />
      </div>
    </div>
  );
}

/** The five legal pages as a row of links, for footers. */
export function LegalLinks({ className = '' }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t('landing:legal.nav')}
      className={`flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] ${className}`}
    >
      {LEGAL_DOCS.map((d) => (
        <Link key={d} to={`/legal/${d}`} className="text-soft hover:text-ink">
          {LEGAL_TITLES[d]}
        </Link>
      ))}
    </nav>
  );
}
