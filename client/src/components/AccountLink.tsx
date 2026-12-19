/** Settings: the member's account page at the sign-in provider (name, photo, sign-in methods), when it has one. */
export function AccountLink({ href }: { href: string | null | undefined }) {
  if (!href) return null;
  return (
    <a className="btn btn-quiet btn-sm" href={href}>
      Mon compte
    </a>
  );
}
