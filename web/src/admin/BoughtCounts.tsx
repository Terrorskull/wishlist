import type { Gift } from './Gifts'

/** Shows nothing when the server sent no counts, as for the owner's own wishes. */
export default function BoughtCounts({ gift }: { gift: Gift }) {
  if (gift.bought === undefined) return null
  return (
    <>
      <p className="meta">
        {gift.bought} of {gift.quantity} bought
      </p>
      {gift.boughtByList?.map((entry) => (
        <p key={entry.listId} className="meta">
          {entry.title}: {entry.quantity}
        </p>
      ))}
    </>
  )
}
