import type { ReactNode } from 'react';

/**
 * Settings: the member's account page at the sign-in provider (name, photo, sign-in methods), when it has one.
 * `className` and `children`: the same link drawn as a row of the Settings menu.
 */
export function AccountLink({ href, className = 'btn btn-quiet btn-sm', children = 'Mon compte' }: { href: string | null | undefined; className?: string; children?: ReactNode }) {
  if (!href) return null;
  return (
    <a className={className} href={href}>
      {children}
    </a>
  );
}
