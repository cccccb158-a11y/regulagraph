import React from 'react';
import { ArtifactType, TraceEdge, TraceNodeSummary } from '../types';

interface Props {
  nodes: TraceNodeSummary[];
  edges: TraceEdge[];
  selectedKey: string | null;
  onSelect: (node: TraceNodeSummary) => void;
}

const COLUMNS: Array<{ title: string; types: ArtifactType[]; accent: string }> = [
  { title: 'CAPA / Field Input', types: ['CAPA'], accent: '#7c3aed' },
  { title: 'Requirements', types: ['REQUIREMENT'], accent: '#0052cc' },
  { title: 'Hazards (FMEA)', types: ['HAZARD'], accent: '#dc2626' },
  { title: 'Design & Controls', types: ['DESIGN', 'MITIGATION'], accent: '#0891b2' },
  { title: 'Verification (OQ/PQ)', types: ['VERIFICATION', 'OTHER'], accent: '#059669' },
];

function formatShortOwner(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2 && /^(dr|mr|ms|mrs|prof)\.?$/i.test(parts[0])) {
    return `${parts[0]} ${parts[1]}`;
  }
  return parts[0] || 'Unassigned';
}

export const TraceGraphSvg: React.FC<Props> = ({ nodes, edges, selectedKey, onSelect }) => {
  const colWidth = 225;
  const cardW = 190;
  const cardH = 74;
  const rowGap = 24;
  const topPad = 48;

  const colBuckets = COLUMNS.map((col) =>
    nodes.filter((n) => col.types.includes(n.artifactType))
  );
  const maxRows = Math.max(1, ...colBuckets.map((b) => b.length));
  const width = COLUMNS.length * colWidth + 32;
  const height = topPad + maxRows * (cardH + rowGap) + 28;

  const posMap = new Map<string, { x: number; y: number; colIdx: number }>();
  colBuckets.forEach((bucket, colIdx) => {
    bucket.forEach((node, rowIdx) => {
      posMap.set(node.key, {
        x: 16 + colIdx * colWidth,
        y: topPad + rowIdx * (cardH + rowGap),
        colIdx,
      });
    });
  });

  return (
    <div className="graph-container">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        style={{ maxWidth: '100%', height: 'auto', display: 'block' }}
        role="img"
        aria-label="V-Model Regulatory Traceability Graph"
      >
        <defs>
          <marker id="arrow-normal" markerWidth="8" markerHeight="8" refX="7" refY="3.5" orient="auto">
            <polygon points="0 0, 8 3.5, 0 7" fill="#64748b" />
          </marker>
          <marker id="arrow-suspect" markerWidth="8" markerHeight="8" refX="7" refY="3.5" orient="auto">
            <polygon points="0 0, 8 3.5, 0 7" fill="#d97706" />
          </marker>
        </defs>

        {/* Column Headers */}
        {COLUMNS.map((col, idx) => (
          <g key={col.title} transform={`translate(${16 + idx * colWidth}, 12)`}>
            <rect width={cardW} height={24} rx={6} fill="#e2e8f0" opacity={0.65} />
            <circle cx={12} cy={12} r={4} fill={col.accent} />
            <text x={22} y={16} fontSize={11} fontWeight={700} fill="#334155">
              {col.title}
            </text>
          </g>
        ))}

        {/* Directed Edges */}
        {edges.map((edge) => {
          const fromPos = posMap.get(edge.from);
          const toPos = posMap.get(edge.to);
          if (!fromPos || !toPos) return null;

          const forward = toPos.colIdx >= fromPos.colIdx;
          const x1 = forward ? fromPos.x + cardW : fromPos.x;
          const y1 = fromPos.y + cardH / 2;
          const x2 = forward ? toPos.x : toPos.x + cardW;
          const y2 = toPos.y + cardH / 2;
          const dx = Math.max(40, Math.abs(x2 - x1) * 0.45);
          const c1x = forward ? x1 + dx : x1 - dx;
          const c2x = forward ? x2 - dx : x2 + dx;
          const d = `M ${x1} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${x2} ${y2}`;

          return (
            <path
              key={`${edge.from}-${edge.to}`}
              d={d}
              fill="none"
              stroke={edge.suspect ? '#d97706' : '#94a3b8'}
              strokeWidth={edge.suspect ? 2.5 : 1.6}
              strokeDasharray={edge.suspect ? '6 4' : undefined}
              markerEnd={edge.suspect ? 'url(#arrow-suspect)' : 'url(#arrow-normal)'}
            />
          );
        })}

        {/* Nodes */}
        {nodes.map((node) => {
          const pos = posMap.get(node.key);
          if (!pos) return null;
          const colMeta = COLUMNS[pos.colIdx];
          const isSelected = selectedKey === node.key;
          const hasBlocker =
            node.isOrphan ||
            node.hasSuspectLinks ||
            node.fmea?.riskLevel === 'UNACCEPTABLE';
          const borderColor = isSelected
            ? '#0052cc'
            : node.hasSuspectLinks
              ? '#d97706'
              : hasBlocker
                ? '#dc2626'
                : '#cbd5e1';

          return (
            <g
              key={node.key}
              transform={`translate(${pos.x}, ${pos.y})`}
              onClick={() => onSelect(node)}
              style={{ cursor: 'pointer' }}
            >
              <rect
                width={cardW}
                height={cardH}
                rx={10}
                fill="#ffffff"
                stroke={borderColor}
                strokeWidth={isSelected ? 2.5 : hasBlocker ? 2 : 1.2}
              />
              <rect width={5} height={cardH} rx={3} fill={colMeta.accent} />
              <text x={14} y={19} fontSize={11.5} fontWeight={800} fill="#0f172a" fontFamily="ui-monospace, monospace">
                {node.key}
              </text>
              {node.fmea && (
                <g transform={`translate(${cardW - 60}, 7)`}>
                  <rect
                    width={52}
                    height={16}
                    rx={8}
                    fill={
                      node.fmea.riskLevel === 'UNACCEPTABLE'
                        ? '#fee2e2'
                        : node.fmea.riskLevel === 'ALARP'
                          ? '#fef3c7'
                          : '#dcfce7'
                    }
                  />
                  <text
                    x={26}
                    y={11.5}
                    textAnchor="middle"
                    fontSize={9.5}
                    fontWeight={700}
                    fill={
                      node.fmea.riskLevel === 'UNACCEPTABLE'
                        ? '#b91c1c'
                        : node.fmea.riskLevel === 'ALARP'
                          ? '#b45309'
                          : '#15803d'
                    }
                  >
                    RPN {node.fmea.rpn}
                  </text>
                </g>
              )}
              {node.hasSuspectLinks && (
                <g transform={`translate(${cardW - 64}, 7)`}>
                  <rect width={56} height={16} rx={8} fill="#fef3c7" />
                  <text x={28} y={11.5} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#b45309">
                    SUSPECT
                  </text>
                </g>
              )}
              {node.isOrphan && !node.hasSuspectLinks && (
                <g transform={`translate(${cardW - 58}, 7)`}>
                  <rect width={50} height={16} rx={8} fill="#fee2e2" />
                  <text x={25} y={11.5} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#b91c1c">
                    ORPHAN
                  </text>
                </g>
              )}
              <text x={14} y={37} fontSize={11} fill="#334155">
                {node.summary.length > 26 ? `${node.summary.slice(0, 26)}…` : node.summary}
              </text>
              <text x={14} y={53} fontSize={10} fill="#64748b">
                {node.status} · {formatShortOwner(node.assigneeName)}
              </text>
              <text x={14} y={66} fontSize={9.5} fill={node.gapReasons.length > 0 ? '#dc2626' : '#059669'} fontWeight={600}>
                {node.gapReasons.length > 0 ? `${node.gapReasons.length} gap(s) detected` : '✓ Traceable'}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
