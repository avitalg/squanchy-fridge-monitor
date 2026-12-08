import type { Excursion, FridgeSummary, Gap, Period } from '../../../shared/types.ts';
import { formatDate, formatDateTime, formatDuration, formatTemp } from '../../../shared/format.ts';
import { BRIEF_EXCURSION_MINUTES, LIMIT_C } from '../../../server/domain/config.ts';

/** Which rows to list. Kept in the URL (`?times=`) so a refresh and a saved PDF stay filtered. */
export type Times = 'all' | 'over' | 'door';

export function timesFrom(value: string | null): Times {
  return value === 'over' || value === 'door' ? value : 'all';
}

export function matching(excursions: Excursion[], times: Times): Excursion[] {
  if (times === 'over') {
    return excursions.filter((excursion) => !excursion.brief);
  }
  if (times === 'door') {
    return excursions.filter((excursion) => excursion.brief);
  }
  return excursions;
}

/** The one-line answer for this fridge, for the times the inspector asked to see. */
export function summaryFor(fridge: FridgeSummary, times: Times): string {
  const { analysis } = fridge;
  if (analysis.latest === null) {
    return analysis.errorReadings === 0
      ? 'No readings for these dates.'
      : `No temperatures: the logger wrote ${analysis.errorReadings === 1 ? '1 error reading' : `${analysis.errorReadings} error readings`}.`;
  }
  const sustained = analysis.excursions.filter((excursion) => !excursion.brief);
  const briefCount = analysis.excursions.length - sustained.length;
  const minutesAbove = sustained.reduce((sum, excursion) => sum + excursion.durationMinutes, 0);
  const sustainedSentence =
    sustained.length === 0
      ? null
      : `Above ${LIMIT_C}°C ${sustained.length} time${sustained.length === 1 ? '' : 's'}, ${formatDuration(minutesAbove)} in total.`;
  const doorSentence = `${briefCount === 1 ? '1 door opening' : `${briefCount} door openings`} (${BRIEF_EXCURSION_MINUTES} minutes or less)`;

  if (times === 'over') {
    return sustainedSentence ?? `No times over ${BRIEF_EXCURSION_MINUTES} minutes.`;
  }
  if (times === 'door') {
    return briefCount === 0 ? 'No door openings in these dates.' : `${doorSentence}.`;
  }
  const summary = sustainedSentence ?? `Stayed at or under ${LIMIT_C}°C the whole time.`;
  return briefCount === 0 ? summary : `${summary} ${doorSentence}, shown in grey.`;
}

/** The sentence under the title, on the page and in the file. */
export function reportIntro(period: Period, branch: string, times: Times): string {
  const dates = `${formatDate(period.from, { withYear: true })} to ${formatDate(period.to, { withYear: true })}`;
  const where = branch === '' ? '' : ` · ${branch}`;
  const kind =
    times === 'over'
      ? ` Only times over ${BRIEF_EXCURSION_MINUTES} minutes.`
      : times === 'door'
        ? ` Only door openings (${BRIEF_EXCURSION_MINUTES} minutes or less).`
        : '';
  return `${dates}${where}. Each time runs from the first reading above the limit to the first reading at or under it again.${kind}`;
}

export function reportFilename(period: Period, branch: string, times: Times): string {
  const slug = branch
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const parts = ['fridge-temperatures'];
  if (slug !== '') {
    parts.push(slug);
  }
  parts.push(period.from, 'to', period.to);
  if (times === 'over') {
    parts.push('over-30-minutes');
  }
  if (times === 'door') {
    parts.push('door-openings');
  }
  return `${parts.join('-')}.pdf`;
}

function excursionWhen(excursion: Excursion): string {
  const start = formatDateTime(excursion.start, { withYear: true });
  if (excursion.end === null) {
    return excursion.endReason === 'ongoing'
      ? `${start}, still above`
      : `${start}, data stops, end unknown`;
  }
  const sameDay = excursion.end.slice(0, 10) === excursion.start.slice(0, 10);
  const end = sameDay
    ? excursion.end.slice(11, 16)
    : formatDateTime(excursion.end, { withYear: true });
  return `${start} to ${end}`;
}

function excursionLength(excursion: Excursion): string {
  const text = formatDuration(excursion.durationMinutes);
  if (excursion.endReason === 'ongoing') {
    return `${text} so far`;
  }
  return excursion.endReason === 'no-data' ? `at least ${text}` : text;
}

function gapLine(gap: Gap): string {
  return `No data for ${formatDuration(gap.minutes)}: from ${formatDateTime(gap.start, { withYear: true })} to ${formatDateTime(gap.end, { withYear: true })}`;
}

interface PdfLine {
  text: string;
  size: number;
  bold: boolean;
  /** Space above this line. A new page does not keep it, so a heading is not pushed down. */
  gap: number;
  grey: boolean;
}

function pdfLine(
  text: string,
  size: number,
  options: { bold?: boolean; gap?: number; grey?: boolean } = {},
): PdfLine {
  return {
    text,
    size,
    bold: options.bold ?? false,
    gap: options.gap ?? 0,
    grey: options.grey ?? false,
  };
}

function reportLines(input: {
  period: Period;
  branch: string;
  times: Times;
  fridges: FridgeSummary[];
}): PdfLine[] {
  const lines: PdfLine[] = [
    pdfLine('Squanchy Bakery: fridge temperatures', 16, { bold: true }),
    pdfLine(reportIntro(input.period, input.branch, input.times), 10, { gap: 8 }),
  ];
  const byBranch = new Map<string, FridgeSummary[]>();
  input.fridges.forEach((fridge) => {
    const group = byBranch.get(fridge.branch);
    if (group === undefined) {
      byBranch.set(fridge.branch, [fridge]);
    } else {
      group.push(fridge);
    }
  });
  byBranch.forEach((fridges, branch) => {
    lines.push(pdfLine(branch.toUpperCase(), 11, { bold: true, gap: 16 }));
    fridges.forEach((fridge) => {
      lines.push(pdfLine(fridge.name, 12, { bold: true, gap: 12 }));
      lines.push(pdfLine(`logger ${fridge.loggerId ?? '—'}`, 10, { gap: 2 }));
      lines.push(pdfLine(summaryFor(fridge, input.times), 10, { gap: 2 }));
      matching(fridge.analysis.excursions, input.times).forEach((excursion) => {
        const tag = excursion.brief ? 'Door opening' : `Over ${BRIEF_EXCURSION_MINUTES} min`;
        lines.push(pdfLine(excursionWhen(excursion), 10, { gap: 8, grey: excursion.brief }));
        lines.push(
          pdfLine(
            `${excursionLength(excursion)} above · peak ${formatTemp(excursion.peakC)}. ${tag}`,
            10,
            { gap: 1, grey: excursion.brief },
          ),
        );
      });
      fridge.analysis.gaps.forEach((gap) => {
        lines.push(pdfLine(gapLine(gap), 10, { gap: 6 }));
      });
    });
  });
  return lines;
}

// A4. The built-in Helvetica is enough for this text, so the file needs no embedded font.
const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 48;
const MARGIN_TOP = 52;
const MARGIN_BOTTOM = 48;
const MAX_TEXT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

/** WinAnsi bytes for the few characters Helvetica does not have as ASCII. */
const WIN_ANSI: Record<string, number> = {
  '\u00b0': 0xb0, // °
  '\u00b7': 0xb7, // ·
  '\u2014': 0x97, // —
  '\u2013': 0x96, // –
};

function pdfString(text: string): string {
  let out = '';
  for (const char of text) {
    if (char === '\\' || char === '(' || char === ')') {
      out += `\\${char}`;
      continue;
    }
    const code = char.charCodeAt(0);
    if (code >= 32 && code <= 126) {
      out += char;
      continue;
    }
    const byte = WIN_ANSI[char];
    out += byte === undefined ? '?' : `\\${byte.toString(8).padStart(3, '0')}`;
  }
  return `(${out})`;
}

function wrap(text: string, size: number): string[] {
  const maxChars = Math.max(8, Math.floor(MAX_TEXT_WIDTH / (size * 0.52)));
  const lines: string[] = [];
  let line = '';
  const take = (word: string) => {
    let rest = word;
    while (rest.length > maxChars) {
      if (line !== '') {
        lines.push(line);
        line = '';
      }
      lines.push(rest.slice(0, maxChars));
      rest = rest.slice(maxChars);
    }
    const next = line === '' ? rest : `${line} ${rest}`;
    if (line !== '' && next.length > maxChars) {
      lines.push(line);
      line = rest;
    } else {
      line = next;
    }
  };
  text.split(' ').forEach(take);
  if (line !== '') {
    lines.push(line);
  }
  return lines.length === 0 ? [''] : lines;
}

function layout(lines: PdfLine[]): string[] {
  const pages: string[][] = [[]];
  let y = PAGE_HEIGHT - MARGIN_TOP;

  const nextPage = () => {
    pages.push([]);
    y = PAGE_HEIGHT - MARGIN_TOP;
  };

  lines.forEach((line) => {
    wrap(line.text, line.size).forEach((part, index) => {
      const gap = index === 0 ? line.gap : 2;
      const height = line.size + 3;
      const room = pages[pages.length - 1].length === 0 ? 0 : gap;
      if (y - room - height < MARGIN_BOTTOM) {
        nextPage();
      } else {
        y -= room;
      }
      y -= height;
      const font = line.bold ? 'F2' : 'F1';
      const color = line.grey ? '0.45 0.45 0.45 rg' : '0 0 0 rg';
      pages[pages.length - 1].push(
        `${color}\nBT /${font} ${line.size} Tf 1 0 0 1 ${MARGIN_X} ${y.toFixed(2)} Tm ${pdfString(part)} Tj ET`,
      );
    });
  });

  return pages.map((commands, index) => {
    const number = `0 0 0 rg\nBT /F1 9 Tf 1 0 0 1 ${MARGIN_X} 32 Tm ${pdfString(`Page ${index + 1} of ${pages.length}`)} Tj ET`;
    return `${commands.join('\n')}\n${number}\n`;
  });
}

function buildPdf(streams: string[]): Uint8Array {
  // 1 catalog, 2 page tree, 3 Helvetica, 4 Helvetica-Bold, then each page and its content.
  const pageIds = streams.map((_, index) => 5 + index * 2);
  const kids = pageIds.map((id) => `${id} 0 R`).join(' ');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${streams.length} /Kids [${kids}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ];
  streams.forEach((stream, index) => {
    const contentId = pageIds[index] + 1;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Contents ${contentId} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>`,
    );
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
  });

  let file = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(file.length);
    file += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const startxref = file.length;
  file += `xref\n0 ${objects.length + 1}\n`;
  file += '0000000000 65535 f \n';
  offsets.forEach((offset) => {
    file += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${startxref}\n%%EOF\n`;
  return latin1(file);
}

function latin1(file: string): Uint8Array {
  const bytes = new Uint8Array(file.length);
  for (let i = 0; i < file.length; i += 1) {
    bytes[i] = file.charCodeAt(i);
  }
  return bytes;
}

/** A text PDF of the report. Helvetica is a standard font, so there is no PDF library. */
export function reportPdf(input: {
  period: Period;
  branch: string;
  times: Times;
  fridges: FridgeSummary[];
}): Uint8Array {
  return buildPdf(layout(reportLines(input)));
}

/**
 * A phone that can share a file gets the share sheet (Save to Files, Mail).
 * Everywhere else the file downloads. The print dialog is a poor fit on a phone.
 */
export function savePdf(bytes: Uint8Array, filename: string): void {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  const file = new File([copy], filename, { type: 'application/pdf' });
  if (shareOnThisPhone(file)) {
    void navigator
      .share({ files: [file], title: 'Fridge temperatures' })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
        downloadFile(file);
      });
    return;
  }
  downloadFile(file);
}

function shareOnThisPhone(file: File): boolean {
  if (
    navigator.maxTouchPoints < 1 ||
    typeof navigator.share !== 'function' ||
    typeof navigator.canShare !== 'function'
  ) {
    return false;
  }
  try {
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoking in this turn cancels the download before the browser has read the file.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
