/** Every threshold the analysis uses, in one place. */
export const DEFAULT_LIMIT_C = 5;
/** A limit outside this range is a typo, not a fridge. */
export const MIN_LIMIT_C = -30;
export const MAX_LIMIT_C = 30;
export const GAP_MINUTES = 60;
export const BRIEF_EXCURSION_MINUTES = 30;
/** An excursion that crosses the edge of the chosen dates is followed this far outside them. */
export const EXCURSION_LOOKAROUND_DAYS = 2;
export const TREND_WINDOW_HOURS = 24;
export const TREND_MIN_HOURS = 12;
export const TREND_MIN_C_PER_DAY = 1;
/**
 * A fridge that is dying slowly rises less than a degree a day, so one day of data misses it.
 * Two days smooth out the daily wobble (healthy fridges stay within 0.1°C a day), which is why
 * the bar can be lower.
 */
export const SLOW_TREND_WINDOW_HOURS = 48;
export const SLOW_TREND_MIN_HOURS = 36;
export const SLOW_TREND_MIN_C_PER_DAY = 0.5;
/** A fridge in °C never reads this warm, and one in °F never reads this cold. */
export const UNIT_SANITY_LINE = 20;
/**
 * A logger nobody has set a unit for is read as °F when nearly all its values sit in this range:
 * a fridge in °C never reads 32-50 for a day without someone noticing, one in °F does.
 */
export const FRIDGE_F_MIN = 32;
export const FRIDGE_F_MAX = 50;
export const UNIT_GUESS_MIN_READINGS = 96;
export const UNIT_GUESS_MIN_SHARE = 0.9;
export const OVERVIEW_DAYS = 7;
export const MAX_PERIOD_DAYS = 366;
/** A logger move this far past the newest reading is a typo in the date, not a plan. */
export const MAX_MOVE_DAYS_AFTER_NEWEST_READING = 31;

/** A branch or fridge name is a label on a tile, not a paragraph. */
export const MAX_NAME_LENGTH = 60;
