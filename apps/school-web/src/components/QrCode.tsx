import qrcode from 'qrcode-generator';
import { useMemo } from 'react';

/** A crisp, scalable QR code drawn as SVG (prints sharply). Error correction M survives a worn card. */
export function QrCode({ value, size = 120, label }: { value: string; size?: number; label: string }) {
  const { count, path } = useMemo(() => {
    const qrCode = qrcode(0, 'M');
    qrCode.addData(value);
    qrCode.make();
    const moduleCount = qrCode.getModuleCount();
    let pathData = '';
    for (let row = 0; row < moduleCount; row++) for (let column = 0; column < moduleCount; column++) if (qrCode.isDark(row, column)) pathData += `M${column} ${row}h1v1h-1z`;
    return { count: moduleCount, path: pathData };
  }, [value]);
  const quiet = 2; // quiet zone, in modules, so scanners find the edges
  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox={`${-quiet} ${-quiet} ${count + quiet * 2} ${count + quiet * 2}`} shapeRendering="crispEdges" className="bg-white">
      <rect x={-quiet} y={-quiet} width={count + quiet * 2} height={count + quiet * 2} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
