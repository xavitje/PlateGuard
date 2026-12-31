/** A guest as a plate with the seat number; a saffron ring means an allergy. */
export function Plate({ n, allergy }: { n: number; allergy: boolean }) {
  return (
    <span aria-hidden="true" className="plate" data-allergy={allergy}>
      {n}
    </span>
  );
}
