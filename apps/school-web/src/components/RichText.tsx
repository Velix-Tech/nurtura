import katex from 'katex';
import 'katex/dist/katex.min.css';
import { Fragment } from 'react';
import { parseRichText } from '../domain/richText';

/** Line breaks kept as typed. */
const lines = (text: string) => text.split('\n').map((line, index) => <Fragment key={index}>{index > 0 && <br />}{line}</Fragment>);

/**
 * Shows exam rich text (see domain/richText). Equations render with KaTeX; a broken equation shows in red
 * instead of breaking the page, so authors spot it in the preview.
 */
export function RichText({ source, className }: { source: string; className?: string }) {
  return (
    <span className={className}>
      {parseRichText(source).map((segment, index) => {
        if (segment.kind === 'bold') return <strong key={index}>{lines(segment.text)}</strong>;
        if (segment.kind === 'italic') return <em key={index}>{lines(segment.text)}</em>;
        if (segment.kind === 'highlight') return <mark key={index} className="rounded bg-amber-200/70 px-0.5 text-inherit">{lines(segment.text)}</mark>;
        // KaTeX output is generated markup, not author HTML: with `trust: false` it cannot carry links or scripts.
        if (segment.kind === 'math') return <span key={index} dangerouslySetInnerHTML={{ __html: katex.renderToString(segment.text, { throwOnError: false, trust: false, strict: 'ignore' }) }} />;
        return <Fragment key={index}>{lines(segment.text)}</Fragment>;
      })}
    </span>
  );
}
