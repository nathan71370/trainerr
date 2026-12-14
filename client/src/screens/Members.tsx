import { useStore } from '../store';
import { Top } from '../components/ui';

/** « Membres » segment of the Fil screen: the members list comes with the next step. */
export function MembersPlaceholder() {
  return <div className="blank">Bientôt.</div>;
}

/** A member's page (`{ name: 'member', id }`): placeholder until the members list is built. */
export function MemberPage({ id }: { id: number }) {
  const go = useStore((s) => s.go);
  return (
    <>
      <Top title="Membre">
        <button className="btn btn-quiet btn-sm" onClick={() => go({ name: 'feed' })}>
          ‹ Fil
        </button>
      </Top>
      <MembersPlaceholder key={id} />
    </>
  );
}
