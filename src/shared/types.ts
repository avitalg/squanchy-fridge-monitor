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
  /** Warming (+) or cooling (-) in °C per day over the last day of data, when there is enough. */
  trendCPerDay: number | null;
  minutesAboveLimit: number;
}
