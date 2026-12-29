import { Fragment } from 'react';
import Notation from '../chat/Notation';
import { cn } from '../../lib/utils';

/** Question text with its line breaks kept and its maths typeset. Text without maths stays as it is, so a "_____" blank survives. */
export function QuestionText({ text, className }: { text: string; className?: string }) {
  const src = String(text ?? '');
  const parts = src.includes('$$') ? [src] : src.split('\n');
  return (
    <span className={cn('break-words', className)}>
      {parts.map((line, i) => <Fragment key={i}>{i > 0 && <br />}{/[$^]/.test(line) ? <Notation text={line} /> : line}</Fragment>)}
    </span>
  );
}
