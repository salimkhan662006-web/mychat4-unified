// NeoXA: what is known about one answer, drawn into the column beside the chat.
import { useContext } from "react";
import { createPortal } from "react-dom";
import { RecordColumn } from "../recordContext";

const LEVELS = { mid: "Mid", high: "High", max: "Max" };

export function useRecord(id) {
  const column = useContext(RecordColumn);
  return { inColumn: !!column.host, here: !!column.host && column.shown === id, host: column.host, show: () => column.show(id) };
}

// rows: [[name, value, tone]]. Rows without a value are left out.
export function AnswerRecord({ record, provider, models, rows, children }) {
  if (!record.here) {
    return record.inColumn && provider ? <button type="button" className="btn-bare nx-show" onClick={record.show}>Show its record</button> : null;
  }
  const [id, level] = (provider || "").split(" · ");
  const all = [
    ["Model", (models || []).find((m) => m.id === id)?.label || id],
    ["Thinking", LEVELS[level]],
    ...rows,
  ];
  return createPortal(
    <>
      <dl className="nx-facts">
        {all.filter(([, value]) => value).map(([name, value, tone]) => (
          <div key={name}><dt>{name}</dt><dd className={tone || ""}>{value}</dd></div>
        ))}
      </dl>
      {children}
    </>,
    record.host
  );
}
