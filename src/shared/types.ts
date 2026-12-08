export type Unit = 'C' | 'F';

export type Status = 'red' | 'amber' | 'green' | 'grey';

export interface Reading {
  /** Local time, `YYYY-MM-DDTHH:mm:ss`. */
  ts: string;
  /** `null` = the logger wrote an error instead of a temperature. */
  tempC: number | null;
}

export interface Excursion {
  start: string;
  /** First reading back at or under the limit; `null` when it never came back in the data. */
  end: string | null;
  endReason: 'recovered' | 'ongoing' | 'no-data';
  durationMinutes: number;
  peakC: number;
  /** A short spike, like a door opened for a delivery. */
  brief: boolean;
}

export interface Gap {
  /** Last valid reading before the gap. */
  start: string;
  /** First valid reading after the gap. */
  end: string;
  minutes: number;
}

export interface Analysis {
  status: Status;
  latest: Reading | null;
  excursions: Excursion[];
  gaps: Gap[];
  errorReadings: number;
  /** Warming (+) or cooling (-) in °C per day over the last one or two days of data, when there is enough. */
  trendCPerDay: number | null;
  /** The trend is steep enough to warn about. */
  isWarming: boolean;
  minutesAboveLimit: number;
}

/** Inclusive days, `YYYY-MM-DD`. */
export interface Period {
  from: string;
  to: string;
}

export interface FridgeInfo {
  id: number;
  branch: string;
  name: string;
  limitC: number;
  /** The logger in this fridge now, if any. */
  loggerId: string | null;
}

export interface LoggerInfo {
  id: string;
  unit: Unit;
  /** The fridge this logger is in now, if any. */
  fridgeId: number | null;
}

export interface SettingsData {
  fridges: FridgeInfo[];
  loggers: LoggerInfo[];
}

export interface FridgeSummary extends FridgeInfo {
  analysis: Analysis;
}

export interface Overview {
  /** `null` until the first readings are uploaded. */
  period: Period | null;
  branches: { branch: string; fridges: FridgeSummary[] }[];
}

export interface Assignment {
  id: number;
  loggerId: string;
  fridgeId: number;
  start: string;
  end: string | null;
}

export interface LoggerHistoryEntry {
  loggerId: string;
  start: string;
  end: string | null;
}

export interface FridgePage {
  fridge: FridgeInfo;
  period: Period | null;
  readings: Reading[];
  analysis: Analysis;
  loggerHistory: LoggerHistoryEntry[];
}

export interface Report {
  period: Period;
  fridges: FridgeSummary[];
}

export interface UploadFileInput {
  name: string;
  content: string;
  /** Chosen by Summer when the file does not say which logger it is from. */
  loggerId?: string;
}

export interface FilePreview {
  fileName: string;
  loggerId: string | null;
  unit: Unit;
  unitSource: 'file' | 'settings' | 'guessed' | 'default';
  /** Fridges the logger was in during the file's dates (more than one if it was moved). */
  fridges: { id: number; branch: string; name: string }[];
  readingCount: number;
  newReadingCount: number;
  savedCount: number;
  first: string | null;
  last: string | null;
  problems: string[];
  /** The unit the values look like, when it is not the one used. The preview offers to switch. */
  suggestedUnit: Unit | null;
  /** Readings at times already saved for this logger, but with another value. */
  differentCount: number;
}

export interface UploadResult {
  saved: boolean;
  files: FilePreview[];
}
