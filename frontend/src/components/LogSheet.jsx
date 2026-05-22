/**
 * SVG Driver's Daily Log sheet matching the official FMCSA format.
 *
 * Layout constants (all in SVG user units = px at 1:1):
 *   Total width:  940
 *   Label col:    120  (left edge of grid)
 *   Grid width:   720  (30px × 24h)
 *   Totals col:   60   (after grid)
 *   Padding right: 40
 *   Row height:   40
 *   4 rows → grid height 160
 */

const W = 940
const LABEL_W = 120
const GRID_W = 720
const TOTALS_W = 60
const ROW_H = 40
const GRID_TOP = 180  // Y where the grid rows start (after header)
const GRID_H = ROW_H * 4

const STATUS_ORDER = ['off_duty', 'sleeper_berth', 'driving', 'on_duty_not_driving']
const STATUS_LABELS = {
  off_duty: '1. Off Duty',
  sleeper_berth: '2. Sleeper\nBerth',
  driving: '3. Driving',
  on_duty_not_driving: '4. On Duty\n(Not Driving)',
}
const STATUS_SHORT = {
  off_duty: 'Off Duty',
  sleeper_berth: 'Slp Berth',
  driving: 'Driving',
  on_duty_not_driving: 'On Duty (ND)',
}

// Y center of each status row inside the grid
function rowY(statusIndex) {
  return GRID_TOP + statusIndex * ROW_H + ROW_H / 2
}

function timeToX(timeStr) {
  if (timeStr === '24:00') return LABEL_W + GRID_W
  const [h, m] = timeStr.split(':').map(Number)
  return LABEL_W + ((h + m / 60) / 24) * GRID_W
}

function statusIndex(status) {
  return STATUS_ORDER.indexOf(status)
}

// Hour labels shown on the X-axis
const HOUR_LABELS = [
  { hour: 0, label: 'Mid-\nnight' },
  { hour: 2, label: '2' },
  { hour: 4, label: '4' },
  { hour: 6, label: '6' },
  { hour: 8, label: '8' },
  { hour: 10, label: '10' },
  { hour: 12, label: 'Noon' },
  { hour: 14, label: '2' },
  { hour: 16, label: '4' },
  { hour: 18, label: '6' },
  { hour: 20, label: '8' },
  { hour: 22, label: '10' },
  { hour: 24, label: 'Mid-\nnight' },
]

function formatDate(dateStr) {
  const d = new Date(dateStr + 'T12:00:00')
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
}

function formatHours(h) {
  return h.toFixed(1)
}

// Extra vertical space between grid bottom and remarks section (room for axis labels + total row)
const AXIS_ZONE = 52

export default function LogSheet({ dayLog, dayNumber, currentLocation, pickupLocation, dropoffLocation }) {
  const { date, segments, totals, remarks } = dayLog
  const totalHours = Object.values(totals).reduce((a, b) => a + b, 0)
  const remarksHeight = Math.max(80, remarks.length * 16 + 32)
  const svgHeight = GRID_TOP + GRID_H + AXIS_ZONE + remarksHeight + 20

  return (
    <div className="overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${svgHeight}`}
        width="100%"
        style={{ fontFamily: 'monospace, sans-serif', display: 'block' }}
        aria-label={`Driver's Daily Log for ${date}`}
      >
        {/* ── Outer border ─────────────────────────────────────────────── */}
        <rect x={0} y={0} width={W} height={svgHeight} fill="white" stroke="black" strokeWidth={2} />

        {/* ── Header ───────────────────────────────────────────────────── */}
        <HeaderSection
          date={date}
          dayNumber={dayNumber}
          totalMiles={Math.round((totals.driving || 0) * 55)}
          currentLocation={currentLocation}
        />

        {/* ── Grid background ──────────────────────────────────────────── */}
        <GridBackground />

        {/* ── Status row labels ────────────────────────────────────────── */}
        <RowLabels />

        {/* ── Hour tick marks & labels ─────────────────────────────────── */}
        <HourAxis />

        {/* ── Status lines ─────────────────────────────────────────────── */}
        <StatusLines segments={segments} />

        {/* ── Totals column ────────────────────────────────────────────── */}
        <TotalsColumn totals={totals} totalHours={totalHours} />

        {/* ── Remarks section ──────────────────────────────────────────── */}
        <RemarksSection remarks={remarks} gridBottom={GRID_TOP + GRID_H + AXIS_ZONE} svgHeight={svgHeight} />
      </svg>
    </div>
  )
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function HeaderSection({ date, dayNumber, totalMiles, currentLocation }) {
  return (
    <g>
      {/* Title bar */}
      <rect x={0} y={0} width={W} height={32} fill="#1e3a5f" />
      <text x={12} y={21} fill="white" fontSize={14} fontWeight="bold">
        Driver's Daily Log (24 hours)
      </text>
      <text x={W - 12} y={21} fill="white" fontSize={11} textAnchor="end">
        Original — File at home terminal • Duplicate — Driver retains
      </text>

      {/* Header fields */}
      <rect x={0} y={32} width={W} height={148} fill="white" />
      <line x1={0} y1={32} x2={W} y2={32} stroke="black" strokeWidth={1.5} />

      {/* Row 1: Date + Miles + Vehicle */}
      <text x={12} y={52} fontSize={10} fill="#555" fontWeight="bold">DATE:</text>
      <text x={55} y={52} fontSize={11} fill="black">
        {formatDate(date)}
      </text>
      <text x={12} y={67} fontSize={9} fill="#777">Day {dayNumber}</text>

      <text x={320} y={52} fontSize={10} fill="#555" fontWeight="bold">TOTAL MILES DRIVING TODAY:</text>
      <text x={320} y={66} fontSize={13} fill="black" fontWeight="bold">{totalMiles.toLocaleString()}</text>

      <text x={650} y={52} fontSize={10} fill="#555" fontWeight="bold">TRUCK/TRACTOR No.:</text>
      <text x={650} y={66} fontSize={11} fill="#999">N/A</text>

      <line x1={0} y1={76} x2={W} y2={76} stroke="#ddd" strokeWidth={1} />

      {/* Row 2: From / Carrier / Signature */}
      <text x={12} y={93} fontSize={10} fill="#555" fontWeight="bold">FROM:</text>
      <text x={65} y={93} fontSize={11} fill="black">{currentLocation || '—'}</text>

      <text x={320} y={93} fontSize={10} fill="#555" fontWeight="bold">NAME OF CARRIER:</text>
      <text x={320} y={108} fontSize={11} fill="black">Trip Planner App</text>

      <text x={650} y={93} fontSize={10} fill="#555" fontWeight="bold">DRIVER SIGNATURE:</text>
      <text x={650} y={108} fontSize={11} fill="#999" fontStyle="italic">Driver</text>

      <line x1={0} y1={118} x2={W} y2={118} stroke="#ddd" strokeWidth={1} />

      {/* Row 3 */}
      <text x={12} y={136} fontSize={10} fill="#555" fontWeight="bold">MAIN OFFICE ADDRESS:</text>
      <text x={12} y={150} fontSize={10} fill="#999">123 Logistics Way, Anytown, USA</text>

      <text x={320} y={136} fontSize={10} fill="#555" fontWeight="bold">CO-DRIVER:</text>
      <rect x={320} y={140} width={160} height={14} fill="#f9fafb" stroke="#ddd" strokeWidth={0.5} rx={2} />

      <text x={W - 10} y={136} fontSize={10} fill="#555" fontWeight="bold" textAnchor="end">
        TOTAL HOURS →
      </text>

      <line x1={0} y1={160} x2={W} y2={160} stroke="black" strokeWidth={2} />
    </g>
  )
}

function GridBackground() {
  const rows = STATUS_ORDER.map((_, i) => ({
    y: GRID_TOP + i * ROW_H,
    fill: i % 2 === 0 ? '#fafafa' : 'white',
  }))

  return (
    <g>
      {/* Row backgrounds */}
      {rows.map(({ y, fill }, i) => (
        <rect key={i} x={LABEL_W} y={y} width={GRID_W} height={ROW_H} fill={fill} />
      ))}

      {/* Outer grid border */}
      <rect
        x={LABEL_W} y={GRID_TOP}
        width={GRID_W} height={GRID_H}
        fill="none" stroke="black" strokeWidth={1.5}
      />

      {/* Horizontal row dividers */}
      {[1, 2, 3].map(i => (
        <line
          key={i}
          x1={LABEL_W} y1={GRID_TOP + i * ROW_H}
          x2={LABEL_W + GRID_W} y2={GRID_TOP + i * ROW_H}
          stroke="black" strokeWidth={1}
        />
      ))}

      {/* Vertical hour lines — minor every 15 min, major every hour */}
      {Array.from({ length: 24 * 4 + 1 }, (_, i) => {
        const hour = i / 4
        const x = LABEL_W + (hour / 24) * GRID_W
        const isMajor = i % 4 === 0
        const isNoon = hour === 12
        const isMidnight = hour === 0 || hour === 24
        return (
          <line
            key={i}
            x1={x} y1={GRID_TOP}
            x2={x} y2={GRID_TOP + GRID_H}
            stroke={isMidnight || isNoon ? '#333' : isMajor ? '#bbb' : '#e5e5e5'}
            strokeWidth={isMidnight || isNoon ? 1.5 : isMajor ? 0.75 : 0.4}
          />
        )
      })}
    </g>
  )
}

function RowLabels() {
  return (
    <g>
      {/* Label column background */}
      <rect x={0} y={GRID_TOP} width={LABEL_W} height={GRID_H} fill="#f0f4f8" />
      <line x1={LABEL_W} y1={GRID_TOP} x2={LABEL_W} y2={GRID_TOP + GRID_H} stroke="black" strokeWidth={1.5} />

      {STATUS_ORDER.map((status, i) => {
        const y = GRID_TOP + i * ROW_H
        const lines = STATUS_LABELS[status].split('\n')
        return (
          <g key={status}>
            {i > 0 && (
              <line x1={0} y1={y} x2={LABEL_W} y2={y} stroke="#bbb" strokeWidth={1} />
            )}
            <text
              x={LABEL_W - 6}
              y={y + ROW_H / 2 - (lines.length > 1 ? 6 : 0)}
              textAnchor="end"
              fontSize={10}
              fontWeight="bold"
              fill="#1e3a5f"
            >
              {lines[0]}
            </text>
            {lines[1] && (
              <text
                x={LABEL_W - 6}
                y={y + ROW_H / 2 + 8}
                textAnchor="end"
                fontSize={10}
                fontWeight="bold"
                fill="#1e3a5f"
              >
                {lines[1]}
              </text>
            )}
          </g>
        )
      })}
    </g>
  )
}

function HourAxis() {
  const axisY = GRID_TOP + GRID_H
  return (
    <g>
      {/* Axis baseline */}
      <line x1={LABEL_W} y1={axisY} x2={LABEL_W + GRID_W} y2={axisY} stroke="black" strokeWidth={1.5} />

      {/* Single-digit hour ticks between labels */}
      {Array.from({ length: 25 }, (_, h) => {
        const x = LABEL_W + (h / 24) * GRID_W
        const isBold = h === 0 || h === 12 || h === 24
        return (
          <line
            key={h}
            x1={x} y1={axisY}
            x2={x} y2={axisY + (isBold ? 10 : 5)}
            stroke="black" strokeWidth={isBold ? 1.5 : 0.75}
          />
        )
      })}

      {/* Labels */}
      {HOUR_LABELS.map(({ hour, label }) => {
        const x = LABEL_W + (hour / 24) * GRID_W
        const lines = label.split('\n')
        return (
          <g key={hour}>
            {lines.map((line, li) => (
              <text
                key={li}
                x={x}
                y={axisY + 16 + li * 11}
                textAnchor="middle"
                fontSize={9}
                fontWeight={hour === 0 || hour === 12 || hour === 24 ? 'bold' : 'normal'}
                fill="#333"
              >
                {line}
              </text>
            ))}
          </g>
        )
      })}

      {/* Hour numbers (1-23) in small text above axis */}
      {Array.from({ length: 23 }, (_, i) => {
        const h = i + 1
        if ([2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22].includes(h)) return null
        const x = LABEL_W + (h / 24) * GRID_W
        return (
          <text key={h} x={x} y={axisY - 3} textAnchor="middle" fontSize={7.5} fill="#888">
            {h}
          </text>
        )
      })}
    </g>
  )
}

function StatusLines({ segments }) {
  if (!segments || segments.length === 0) return null

  const lines = []

  segments.forEach((seg, i) => {
    const x1 = timeToX(seg.start_time)
    const x2 = timeToX(seg.end_time)
    const y = rowY(statusIndex(seg.status))

    // Horizontal line for this segment
    lines.push(
      <line
        key={`h-${i}`}
        x1={x1} y1={y} x2={x2} y2={y}
        stroke="#1e3a5f" strokeWidth={2.5}
        strokeLinecap="square"
      />
    )

    // Vertical connector to next segment
    const next = segments[i + 1]
    if (next) {
      const yNext = rowY(statusIndex(next.status))
      if (yNext !== y) {
        lines.push(
          <line
            key={`v-${i}`}
            x1={x2} y1={y} x2={x2} y2={yNext}
            stroke="#1e3a5f" strokeWidth={2.5}
            strokeLinecap="square"
          />
        )
      }
    }
  })

  return <g>{lines}</g>
}

function TotalsColumn({ totals, totalHours }) {
  const totalsX = LABEL_W + GRID_W
  const borderX = totalsX + TOTALS_W

  return (
    <g>
      {/* Column background */}
      <rect x={totalsX} y={GRID_TOP} width={TOTALS_W} height={GRID_H} fill="#f0f9ff" />
      <rect x={totalsX} y={GRID_TOP} width={TOTALS_W} height={GRID_H} fill="none" stroke="black" strokeWidth={1.5} />

      {/* Values */}
      {STATUS_ORDER.map((status, i) => (
        <text
          key={status}
          x={totalsX + TOTALS_W / 2}
          y={GRID_TOP + i * ROW_H + ROW_H / 2 + 4}
          textAnchor="middle"
          fontSize={12}
          fontWeight="bold"
          fill="#1e3a5f"
        >
          {formatHours(totals[status] || 0)}
        </text>
      ))}

      {/* Total row — positioned BELOW axis labels (AXIS_ZONE gives enough clearance) */}
      <rect
        x={totalsX} y={GRID_TOP + GRID_H + AXIS_ZONE - 22}
        width={TOTALS_W} height={22}
        fill="#1e3a5f"
      />
      <text
        x={totalsX + TOTALS_W / 2}
        y={GRID_TOP + GRID_H + AXIS_ZONE - 6}
        textAnchor="middle"
        fontSize={11}
        fontWeight="bold"
        fill="white"
      >
        {formatHours(totalHours)}
      </text>

      {/* Header label */}
      <text
        x={totalsX + TOTALS_W / 2}
        y={GRID_TOP - 6}
        textAnchor="middle"
        fontSize={8}
        fontWeight="bold"
        fill="#555"
      >
        TOTAL
      </text>
      <text
        x={totalsX + TOTALS_W / 2}
        y={GRID_TOP - 0}
        textAnchor="middle"
        fontSize={8}
        fontWeight="bold"
        fill="#555"
      >
        HRS
      </text>
    </g>
  )
}

function RemarksSection({ remarks, gridBottom, svgHeight }) {
  return (
    <g>
      <line x1={0} y1={gridBottom} x2={W} y2={gridBottom} stroke="black" strokeWidth={2} />
      {/* REMARKS label and instruction on the same baseline, clearly separated */}
      <text x={12} y={gridBottom + 16} fontSize={11} fontWeight="bold" fill="#1e3a5f">
        REMARKS:
      </text>
      <text x={105} y={gridBottom + 16} fontSize={8} fill="#888">
        (Enter name of place where you reported and where released from work and each change of duty status)
      </text>
      {remarks.map((remark, i) => (
        <text
          key={i}
          x={12}
          y={gridBottom + 34 + i * 16}
          fontSize={10}
          fill="#333"
        >
          {remark}
        </text>
      ))}
      <line x1={0} y1={svgHeight - 2} x2={W} y2={svgHeight - 2} stroke="black" strokeWidth={1.5} />
    </g>
  )
}
