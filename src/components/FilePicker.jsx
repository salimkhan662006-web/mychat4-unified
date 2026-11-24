// A tick-list of a workforce's files, used to hand-pick the files of a group (IM-4).
// `selected` is a Set of file ids; `onChange` gets the new Set. At most `max` files can be ticked.
export default function FilePicker({ files, selected, onChange, max = 20 }) {
  function toggle(id) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else if (next.size < max) next.add(id);
    onChange(next);
  }
  return (
    <div className="bx-pick">
      {files.map((f) => {
        const on = selected.has(f.id);
        const locked = !on && selected.size >= max;
        return (
          <label key={f.id} className={`bx-pick-row ${on ? "on" : ""} ${locked ? "locked" : ""}`}>
            <input type="checkbox" checked={on} disabled={locked} onChange={() => toggle(f.id)} />
            <span className="bx-pick-name">{f.filename}</span>
          </label>
        );
      })}
    </div>
  );
}