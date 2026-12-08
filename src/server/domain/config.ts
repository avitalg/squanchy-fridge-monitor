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
/** A fridge in °C never reads this warm, and one in °F never reads this cold. */
export const UNIT_SANITY_LINE = 20;
export const OVERVIEW_DAYS = 7;
export const MAX_PERIOD_DAYS = 366;
/** A logger move this far past the newest reading is a typo in the date, not a plan. */
export const MAX_MOVE_DAYS_AFTER_NEWEST_READING = 31;

/** A branch or fridge name is a label on a tile, not a paragraph. */
export const MAX_NAME_LENGTH = 60;
