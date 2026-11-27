import clsx from 'clsx';
import type { InputHTMLAttributes, Ref, TextareaHTMLAttributes } from 'react';

const inputCls = 'block w-full rounded-lg border border-line bg-white px-3 py-2 text-[15px] placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100';
// React 19: `ref` is an ordinary prop, so it passes straight through the spread.
export const Input = (props: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) => <input {...props} className={clsx(inputCls, 'min-h-10', props.className)} />;
export const Textarea = (props: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...props} className={clsx(inputCls, props.className)} />;
