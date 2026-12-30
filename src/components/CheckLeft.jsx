// Under a check that was made just now: how many are left this month, and whether the result could be saved.
export default function CheckLeft({ fresh }) {
  if (!fresh) return null;
  return (
    <>
      {!fresh.saved && <div className="check-hint">This result couldn&apos;t be saved, so it will be gone when you reopen the chat.</div>}
      <div className="check-hint">{Math.max(0, fresh.max - fresh.used)} of {fresh.max} checks left this month.</div>
    </>
  );
}
