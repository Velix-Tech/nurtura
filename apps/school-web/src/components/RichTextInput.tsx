import { Bold, Highlighter, Italic, Sigma } from 'lucide-react';
import { type KeyboardEvent, useLayoutEffect, useRef } from 'react';
import { RichText } from './RichText';
import { InfoTip, Textarea } from './ui';

type Markup = { name: string; icon: typeof Bold; open: string; close: string; placeholder: string; shortcut?: string };
const MARKUPS: Markup[] = [
  { name: 'Bold', icon: Bold, open: '**', close: '**', placeholder: 'bold text', shortcut: 'b' },
  { name: 'Italic', icon: Italic, open: '*', close: '*', placeholder: 'italic text', shortcut: 'i' },
  { name: 'Highlight', icon: Highlighter, open: '==', close: '==', placeholder: 'highlighted text' },
  { name: 'Equation', icon: Sigma, open: '$', close: '$', placeholder: 'x^2' },
];
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** Textarea for exam rich text (see domain/richText) with a formatting toolbar and a live preview. */
export function RichTextInput({ id, value, onChange, rows = 3, placeholder, label }: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  placeholder?: string;
  /** Names the toolbar for screen readers, e.g. "Question text". */
  label: string;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pendingSelection = useRef<[number, number] | null>(null);

  // Restore focus and selection once React has written the new value into the textarea.
  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || !pendingSelection.current) return;
    textarea.focus();
    textarea.setSelectionRange(...pendingSelection.current);
    pendingSelection.current = null;
  }, [value]);

  const apply = (markup: Markup) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const { selectionStart, selectionEnd } = textarea;
    const inner = value.slice(selectionStart, selectionEnd) || markup.placeholder;
    const innerStart = selectionStart + markup.open.length;
    pendingSelection.current = [innerStart, innerStart + inner.length];
    onChange(value.slice(0, selectionStart) + markup.open + inner + markup.close + value.slice(selectionEnd));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
    const markup = MARKUPS.find((candidate) => candidate.shortcut === event.key.toLowerCase());
    if (!markup) return;
    event.preventDefault();
    apply(markup);
  };

  const modifier = isMac ? 'Meta' : 'Control';
  return (
    <div className="space-y-1.5">
      <div role="toolbar" aria-label={`${label} formatting`} aria-controls={id} className="flex flex-wrap items-center gap-1">
        {MARKUPS.map((markup) => (
          <button
            key={markup.name}
            type="button"
            aria-label={markup.shortcut ? `${markup.name} (${isMac ? '⌘' : 'Ctrl+'}${markup.shortcut.toUpperCase()})` : markup.name}
            aria-keyshortcuts={markup.shortcut ? `${modifier}+${markup.shortcut.toUpperCase()}` : undefined}
            title={markup.name}
            // Keep the textarea's selection: a mouse-down on the button would otherwise blur it first.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => apply(markup)}
            className="inline-flex size-8 items-center justify-center rounded-md border border-line bg-white text-muted hover:bg-canvas hover:text-ink"
          >
            <markup.icon className="size-4" aria-hidden />
          </button>
        ))}
        <InfoTip label="How formatting works">
          **bold**, *italic*, ==highlight==, $equation$ in LaTeX (e.g. $\frac{'{1}{2}'}$, $x^2$). Type \$ for a dollar sign.
        </InfoTip>
      </div>
      <Textarea ref={textareaRef} id={id} value={value} rows={rows} placeholder={placeholder} onKeyDown={onKeyDown} onChange={(event) => onChange(event.target.value)} />
      {value.trim() && (
        <div className="rounded-lg bg-canvas px-3 py-2 text-sm">
          <span className="mr-2 text-xs font-medium text-muted">Preview</span>
          <RichText source={value} />
        </div>
      )}
    </div>
  );
}
