import type { UploadFileInput } from '../../shared/types.ts';

/**
 * The sample table from Summer's email and nothing else: her 16 rows, one file per logger,
 * each row's time and temperature exactly as she pasted it, in the order of her sheet.
 * The email doesn't show what a logger file looks like, so the only thing added is the header.
 */
const ROWS_BY_LOGGER: Record<string, [time: string, temp: string][]> = {
  'TL-0512': [
    ['2026-09-14 06:00', '3.8'],
    ['2026-09-14 06:15', '3.9'],
    ['2026-09-14 06:15', '3.9'],
    ['2026-09-14 08:30', '4.0'],
  ],
  // The last row is after the logger moved into the new display fridge.
  'TL-0417': [
    ['2026-09-14 06:00', '4.1'],
    ['2026-09-14 06:15', '9.4'],
    ['2026-09-14 06:30', '4.3'],
    ['2026-09-14 05:45', '4.0'],
    ['2026-09-17 06:00', '3.7'],
  ],
  'TL-0231': [
    ['14/09/2026 06:00', '38.3'],
    ['14/09/2026 06:15', '39.0'],
    ['14/09/2026 06:30', 'ERR'],
  ],
  'TL-0388': [
    ['2026-09-14 06:00', '4.6'],
    ['2026-09-14 06:15', '5.4'],
    ['2026-09-14 06:30', '6.3'],
    ['2026-09-14 06:45', '7.1'],
  ],
};

export function sampleUploads(): UploadFileInput[] {
  return Object.entries(ROWS_BY_LOGGER).map(([loggerId, rows]) => ({
    name: `${loggerId}.csv`,
    content: ['Time,Temp', ...rows.map(([time, temp]) => `${time},${temp}`)].join('\n'),
  }));
}
