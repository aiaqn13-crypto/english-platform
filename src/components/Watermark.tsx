/**
 * Light, tiled watermark with the user's name + short id. Pointer-events none so it never blocks content.
 * Wrap protected content: <Watermark name=".." id="..">...</Watermark>, or use fullscreen for the whole app.
 */
export function Watermark({ name, id, fullscreen = false, children }: { name: string; id: string; fullscreen?: boolean; children?: React.ReactNode }) {
  const text = `${name} · ${id.slice(0, 8)}`;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='320' height='180'><text x='50%' y='50%' fill='rgba(120,120,120,0.09)' font-size='15' font-family='Tahoma,sans-serif' text-anchor='middle' transform='rotate(-25 160 90)'>${escapeXml(text)}</text></svg>`;
  const bg = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
  const overlay = (
    <div aria-hidden className={`pointer-events-none ${fullscreen ? "fixed" : "absolute"} inset-0 z-[60] no-select`} style={{ backgroundImage: bg }} />
  );
  if (fullscreen) return overlay;
  return <div className="relative">{children}{overlay}</div>;
}
function escapeXml(s: string) {
  return s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c]!));
}
