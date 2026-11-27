// Rich text for exam questions, stored as plain text so it is safe to show anywhere:
//   **bold**   *italic*   ==highlight==   $equation$ (LaTeX, e.g. $x^2 + \frac{1}{2}$)   \$ for a dollar sign
// shortcut: styles don't nest (no bold inside a highlight); upgrade to a structured editor if authors need it.

export type RichSegment = { kind: 'text' | 'bold' | 'italic' | 'highlight' | 'math'; text: string };

const TOKEN = /\\\$|\$([^$\n]+)\$|\*\*([^*\n]+)\*\*|==([^=\n]+)==|\*([^*\n]+)\*/g;

export function parseRichText(source: string): RichSegment[] {
  const segments: RichSegment[] = [];
  const pushText = (text: string) => {
    if (!text) return;
    const last = segments.at(-1);
    if (last?.kind === 'text') last.text += text;
    else segments.push({ kind: 'text', text });
  };
  let cursor = 0;
  for (const match of source.matchAll(TOKEN)) {
    pushText(source.slice(cursor, match.index));
    const [whole, math, bold, highlight, italic] = match;
    if (whole === '\\$') pushText('$');
    else if (math !== undefined) segments.push({ kind: 'math', text: math });
    else if (bold !== undefined) segments.push({ kind: 'bold', text: bold });
    else if (highlight !== undefined) segments.push({ kind: 'highlight', text: highlight });
    else segments.push({ kind: 'italic', text: italic! });
    cursor = match.index + whole.length;
  }
  pushText(source.slice(cursor));
  return segments;
}

/** The text without markup, e.g. for a screen-reader label or a one-line summary. */
export const plainText = (source: string) => parseRichText(source).map((segment) => segment.text).join('');
