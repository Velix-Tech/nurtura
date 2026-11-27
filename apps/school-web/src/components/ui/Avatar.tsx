import clsx from 'clsx';

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) {
  const initials = name.split(' ').map((namePart) => namePart[0]).slice(0, 2).join('');
  return (
    <span aria-hidden className={clsx('inline-flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-800', size === 'sm' ? 'size-8 text-xs' : 'size-10 text-sm')}>
      {initials}
    </span>
  );
}
