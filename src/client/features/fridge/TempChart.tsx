import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { LIMIT_C } from '../../../server/domain/config.ts';
import type { Analysis, Excursion, Reading } from '../../../shared/types.ts';
import { formatDate, formatDateTime, formatTemp } from '../../../shared/format.ts';

const QUARTER_HOUR_MS = 15 * 60_000;
const toMs = (ts: string): number => Date.parse(`${ts}Z`);
const fromMs = (ms: number): string => new Date(ms).toISOString().slice(0, 19);

/** Where to stop shading: back under the limit, or where the data stopped. One reading still shows. */
export function excursionEndMs(excursion: Excursion): number {
  const start = toMs(excursion.start);
  const end =
    excursion.end === null ? start + excursion.durationMinutes * 60_000 : toMs(excursion.end);
  return Math.max(end, start + QUARTER_HOUR_MS);
}

/** Error readings are marked on this line: it is always on the chart, which starts at 0°C or lower. */
const ERROR_MARK_C = 0;

/**
 * One point per reading. An error reading has no temperature, so the line breaks there, but it
 * gets a mark of its own: a break alone looks like a gap.
 */
export function chartPoints(readings: Reading[], gaps: Analysis['gaps']) {
  return [
    ...readings.map((reading) => ({
      x: toMs(reading.ts),
      tempC: reading.tempC,
      errorMark: reading.tempC === null ? ERROR_MARK_C : null,
    })),
    // A missing point breaks the line, so a gap is not drawn as a straight line.
    ...gaps.map((gap) => ({ x: toMs(gap.start) + 1, tempC: null, errorMark: null })),
  ].sort((a, b) => a.x - b.x);
}

interface Props {
  readings: Reading[];
  analysis: Analysis;
}

/** Temperature over time: the limit line, excursions shaded red, gaps grey, error readings marked. */
export function TempChart({ readings, analysis }: Props) {
  const firstMs = toMs(readings[0]?.ts ?? '1970-01-01T00:00:00');
  const lastMs = toMs(readings.at(-1)?.ts ?? '1970-01-01T00:00:00');
  // Over two days or less, show hours on the axis; otherwise days.
  const formatTick = (ms: number): string =>
    lastMs - firstMs <= 2 * 86_400_000 ? fromMs(ms).slice(11, 16) : formatDate(fromMs(ms));
  const points = chartPoints(readings, analysis.gaps);
  const errors = analysis.errorReadings;
  const errorLabel =
    errors === 0 ? '' : `, ${errors === 1 ? '1 error reading' : `${errors} error readings`} marked`;

  return (
    <div
      className="h-64 w-full md:h-80"
      role="img"
      aria-label={`Temperature chart with the ${LIMIT_C}°C limit${errorLabel}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
          <XAxis
            dataKey="x"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tickFormatter={formatTick}
            minTickGap={24}
            fontSize={12}
          />
          <YAxis
            domain={[
              (min: number) => Math.floor(Math.min(min, 0)),
              (max: number) => Math.ceil(Math.max(max, LIMIT_C + 2)),
            ]}
            tickFormatter={(value: number) => `${value}°`}
            fontSize={12}
            width={44}
          />
          <Tooltip
            labelFormatter={(ms) => formatDateTime(fromMs(Number(ms)))}
            formatter={(value, name) =>
              name === 'errorMark'
                ? ['ERR', 'Error reading']
                : [formatTemp(Number(value)), 'Temperature']
            }
          />
          {/* Recharts drops an area that reaches past the data unless told otherwise. */}
          {analysis.gaps.map((gap) => (
            <ReferenceArea
              key={`gap-${gap.start}`}
              x1={toMs(gap.start)}
              x2={toMs(gap.end)}
              ifOverflow="extendDomain" // a logger that went quiet: show the silence to the end
              fill="#94a3b8"
              fillOpacity={0.3}
            />
          ))}
          {analysis.excursions.map((excursion) => (
            <ReferenceArea
              key={`excursion-${excursion.start}`}
              x1={toMs(excursion.start)}
              x2={excursionEndMs(excursion)}
              ifOverflow="hidden" // one that started before these dates: cut at the edge
              fill={excursion.brief ? '#f59e0b' : '#dc2626'}
              fillOpacity={0.2}
            />
          ))}
          <ReferenceLine
            y={LIMIT_C}
            stroke="#dc2626"
            strokeDasharray="5 4"
            label={{
              value: `${LIMIT_C}°C`,
              position: 'insideTopLeft',
              fill: '#dc2626',
              fontSize: 12,
            }}
          />
          <Line
            type="monotone"
            dataKey="tempC"
            stroke="#0f172a"
            strokeWidth={1.5}
            dot={false}
            connectNulls={false}
            isAnimationActive={false}
          />
          <Line
            dataKey="errorMark"
            stroke="none"
            dot={{ r: 3, fill: '#b45309', stroke: '#b45309' }}
            activeDot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
