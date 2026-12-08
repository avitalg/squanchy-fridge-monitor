import { detectDateOrder, parseTimestamp } from './parseTimestamp.ts';

describe('parseTimestamp', () => {
  it.each([
    ['2026-09-14 06:00', '2026-09-14T06:00:00'],
    ['2026-09-14T06:00:00', '2026-09-14T06:00:00'],
    ['2026/09/14 6:05:30', '2026-09-14T06:05:30'],
    ['14/09/2026 06:00', '2026-09-14T06:00:00'],
    ['14.09.2026 06:15', '2026-09-14T06:15:00'],
    ['14-09-26 23:45', '2026-09-14T23:45:00'],
    ['  14/09/2026 06:00  ', '2026-09-14T06:00:00'],
    ['2026-09-14', '2026-09-14T00:00:00'],
  ])('normalizes %s', (input, expected) => {
    expect(parseTimestamp(input)).toBe(expected);
  });

  it('reads month-first dates when asked', () => {
    expect(parseTimestamp('09/14/2026 06:00', 'mdy')).toBe('2026-09-14T06:00:00');
  });

  it('ignores the order hint for year-first dates', () => {
    expect(parseTimestamp('2026-09-14 06:00', 'mdy')).toBe('2026-09-14T06:00:00');
  });

  it.each([
    ['14/09/2026 6:00 PM', '2026-09-14T18:00:00'],
    ['14/09/2026 12:30 am', '2026-09-14T00:30:00'],
    ['14/09/2026 12:30 pm', '2026-09-14T12:30:00'],
  ])('handles the 12-hour clock in %s', (input, expected) => {
    expect(parseTimestamp(input)).toBe(expected);
  });

  it.each([
    [''],
    ['ERR'],
    ['3.8'],
    ['38.3'],
    ['31/02/2026 06:00'],
    ['14/13/2026 06:00'],
    ['14/09/2026 25:00'],
    ['14/09/2026 06:61'],
    ['Temperature'],
  ])('rejects %j', (input) => {
    expect(parseTimestamp(input)).toBeNull();
  });
});

describe('detectDateOrder', () => {
  it('defaults to day-first', () => {
    expect(detectDateOrder(['01/02/2026 06:00', '03/04/2026 06:00'])).toBe('dmy');
  });

  it('switches to month-first when a middle value cannot be a month', () => {
    expect(detectDateOrder(['09/13/2026 06:00', '09/14/2026 06:00'])).toBe('mdy');
  });

  it('ignores year-first dates and other text', () => {
    expect(detectDateOrder(['2026-09-14 06:00', 'Time', '4.1'])).toBe('dmy');
  });
});

describe('parseTimestamp, at the edges', () => {
  it.each([
    ['29/02/2028 06:00', '2028-02-29T06:00:00'],
    ['14/09/2026 12:00 AM', '2026-09-14T00:00:00'],
    ['14/09/2026 12:00 PM', '2026-09-14T12:00:00'],
  ])('reads %s', (input, expected) => {
    expect(parseTimestamp(input)).toBe(expected);
  });

  it.each([['29/02/2027 06:00'], ['14/09/2026 24:00'], ['14/09/0999 06:00'], ['06:00 14/09/2026']])(
    'rejects %s',
    (input) => {
      expect(parseTimestamp(input)).toBeNull();
    },
  );

  // Pinned (SPEC §4): with no day above 12, a US file can't be told apart and is read day-first.
  it('reads a month-first file from the 1st to the 12th as day-first', () => {
    expect(detectDateOrder(['09/01/2026 06:00', '09/12/2026 06:00'])).toBe('dmy');
  });
});
