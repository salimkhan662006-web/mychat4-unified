// UP-1b: when the AI thinks a visual helps, two pills sit under its answer: "A · Answer" (the text, always shown)
// and "B · Line graph" (or Pie chart, Table, Flow, Tree, Bar chart). You choose; nothing is sent anywhere, the
// visual already came with the answer. The choice lasts while the chat is open.
import { MessageSquareText, LineChart, PieChart, Table, Workflow, Network, BarChart3 } from "lucide-react";
import Icon from "./Icon";
import { viewLabel } from "../visualLayout";

const ICONS = { line: LineChart, pie: PieChart, table: Table, flow: Workflow, tree: Network, chart: BarChart3 };

export default function ViewPills({ spec, view, onChange }) {
  const IconFor = ICONS[spec.format] || LineChart;
  return (
    <div className="vz-pills" role="group" aria-label="Choose how to see this answer">
      <button type="button" className={`vz-pill ${view === "A" ? "on" : ""}`} aria-pressed={view === "A"} onClick={() => onChange("A")}>
        <Icon icon={MessageSquareText} size={14} />
        <span><span className="vz-letter"><b>A</b> · </span>Answer</span>
      </button>
      <button
        type="button"
        className={`vz-pill ${view === "B" ? "on" : ""}`}
        aria-pressed={view === "B"}
        onClick={() => onChange(view === "B" ? "A" : "B")}
        title="The AI suggests this visual for the answer above"
      >
        <Icon icon={IconFor} size={14} />
        <span><span className="vz-letter"><b>B</b> · </span>{viewLabel(spec)}</span>
      </button>
    </div>
  );
}
