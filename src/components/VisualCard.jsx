// UP-1b: the card around an app-drawn visual (line, pie, table, flow): title, what it is, Expand, Download
// (SVG, PNG, and CSV for tables) and a footer that always says where it came from and what was not checked.
// Expand opens the same drawing full size; Esc or a click outside closes it.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LineChart as LineIcon, PieChart as PieIcon, Table as TableIcon, Workflow, Maximize2, Download, X, Check, TriangleAlert } from "lucide-react";
import Icon from "./Icon";
import { VisualBody } from "./VisualCharts";
import { defaultTitle, describe, footerText } from "../visualLayout";
import { downloadSvg, downloadPng, downloadCsv } from "../visualExport";

const ICONS = { line: LineIcon, pie: PieIcon, table: TableIcon, flow: Workflow };

function DownloadMenu({ spec, getSvg }) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState("");
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  async function run(kind) {
    setOpen(false);
    setErr("");
    try {
      if (kind === "svg") downloadSvg(spec, getSvg());
      else if (kind === "png") await downloadPng(spec, getSvg());
      else downloadCsv(spec);
    } catch {
      setErr("That download didn't work. Try SVG instead.");
    }
  }

  return (
    <div className="vz-dl" ref={ref}>
      <button type="button" className="vz-btn" onClick={() => setOpen((o) => !o)} title="Download" aria-haspopup="menu" aria-expanded={open}>
        <Icon icon={Download} size={14} />
      </button>
      {open && (
        <div className="vz-dl-menu" role="menu">
          <button type="button" role="menuitem" onClick={() => run("svg")}>SVG <span>sharp at any size</span></button>
          <button type="button" role="menuitem" onClick={() => run("png")}>PNG <span>picture, 2× size</span></button>
          {spec.format === "table" && (
            <button type="button" role="menuitem" onClick={() => run("csv")}>CSV <span>opens in Excel</span></button>
          )}
        </div>
      )}
      {err && <div className="vz-dl-err" role="alert">{err}</div>}
    </div>
  );
}

function Footer({ spec }) {
  const f = footerText(spec);
  return (
    <div className={`vz-foot vz-foot-${f.tone}`}>
      {f.tone === "ok" && <Icon icon={Check} size={12} className="ico-inline" />}
      {f.tone === "warn" && <Icon icon={TriangleAlert} size={12} className="ico-inline" />}
      <span className="vz-foot-from">{f.from}</span>
      <span aria-hidden="true"> · </span>
      <span>{f.note}</span>
    </div>
  );
}

function VisualModal({ spec, onClose }) {
  const bodyRef = useRef(null);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div className="preview-modal-overlay" onClick={onClose}>
      <div className="preview-modal vz-modal" role="dialog" aria-modal="true" aria-label={defaultTitle(spec)} onClick={(e) => e.stopPropagation()}>
        <div className="preview-modal-header">
          <div>
            <div className="preview-modal-title">{defaultTitle(spec)}</div>
            <div className="preview-modal-meta">{describe(spec)}</div>
          </div>
          <div className="vz-actions">
            <DownloadMenu spec={spec} getSvg={() => bodyRef.current?.querySelector(".vz-svg")} />
            <button type="button" className="preview-modal-close" onClick={onClose} title="Close"><Icon icon={X} size={14} /></button>
          </div>
        </div>
        <div className="preview-modal-body vz-modal-body" ref={bodyRef}>
          <VisualBody spec={spec} />
          <Footer spec={spec} />
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function VisualCard({ spec }) {
  const [expanded, setExpanded] = useState(false);
  const bodyRef = useRef(null);
  const IconFor = ICONS[spec.format] || LineIcon;

  return (
    <div className={`vz-card vz-${spec.format}-card`} data-origin={spec.origin || "reply"}>
      <div className="vz-head">
        <span className="vz-icon"><Icon icon={IconFor} size={16} /></span>
        <div className="vz-titles">
          <div className="vz-title">{defaultTitle(spec)}</div>
          <div className="vz-meta">{describe(spec)}</div>
        </div>
        <div className="vz-actions">
          <button type="button" className="vz-btn" onClick={() => setExpanded(true)} title="Expand">
            <Icon icon={Maximize2} size={14} />
          </button>
          <DownloadMenu spec={spec} getSvg={() => bodyRef.current?.querySelector(".vz-svg")} />
        </div>
      </div>
      <div className="vz-body" ref={bodyRef}>
        <VisualBody spec={spec} />
      </div>
      <Footer spec={spec} />
      {expanded && <VisualModal spec={spec} onClose={() => setExpanded(false)} />}
    </div>
  );
}
