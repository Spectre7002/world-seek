"use client";

interface Props {
  label: string;
  current: number;
  total: number;
}

export default function WaitingBar({ label, current, total }: Props) {
  const pct = total > 0 ? Math.round((current / total) * 100) : 0;
  return (
    <div className="stack" style={{ gap: 8, minWidth: 200 }}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="muted">{label}</span>
        <span className="mono" style={{ fontSize: 13 }}>
          {current} / {total}
        </span>
      </div>
      <div
        style={{
          height: 6,
          borderRadius: 999,
          backgroundColor: "var(--bg-deep)",
          border: "1px solid var(--border)",
          overflow: "hidden",
        }}
      >
        <div className="scorebar" style={{ width: `${pct}%`, height: "100%" }} />
      </div>
    </div>
  );
}
