import { parseLoggerFile, toCelsius } from './parseLoggerFile.ts';

describe('parseLoggerFile', () => {
  it('reads a simple time,temp file', () => {
    const file = parseLoggerFile(
      'TL-0512_week38.csv',
      'Time,Temp\n2026-09-14 06:00,3.8\n2026-09-14 06:15,3.9\n',
    );
    expect(file.loggerId).toBe('TL-0512');
    expect(file.readings).toEqual([
      { ts: '2026-09-14T06:00:00', value: 3.8 },
      { ts: '2026-09-14T06:15:00', value: 3.9 },
    ]);
    expect(file.badRows).toBe(0);
    expect(file.duplicates).toBe(0);
  });

  it('finds the columns by content when they are in another order', () => {
    const file = parseLoggerFile('x.csv', 'Reading,Recorded at\n4.1,2026-09-14 06:00\n');
    expect(file.readings).toEqual([{ ts: '2026-09-14T06:00:00', value: 4.1 }]);
  });

  it('reads a file saved by Excel for Mac, whose lines end in a bare carriage return', () => {
    const file = parseLoggerFile(
      'x.csv',
      'Time,Temp\r2026-09-14 06:00,3.8\r2026-09-14 06:15,3.9\r',
    );
    expect(file.readings).toEqual([
      { ts: '2026-09-14T06:00:00', value: 3.8 },
      { ts: '2026-09-14T06:15:00', value: 3.9 },
    ]);
  });

  it('works without a header row', () => {
    const file = parseLoggerFile('x.csv', '2026-09-14 06:00,4.1\n2026-09-14 06:15,4.3\n');
    expect(file.readings).toHaveLength(2);
  });

  it('reads the Haifa style: semicolons, day-first dates, ERR and a °F header', () => {
    const content = [
      'Logger: TL-0231',
      'Date/Time;Temperature (°F)',
      '14/09/2026 06:00;38.3',
      '14/09/2026 06:15;39.0',
      '14/09/2026 06:30;ERR',
    ].join('\n');
    const file = parseLoggerFile('haifa.csv', content);
    expect(file.loggerId).toBe('TL-0231');
    expect(file.headerUnit).toBe('F');
    expect(file.readings).toEqual([
      { ts: '2026-09-14T06:00:00', value: 38.3 },
      { ts: '2026-09-14T06:15:00', value: 39 },
      { ts: '2026-09-14T06:30:00', value: null },
    ]);
  });

  it('reads tab separated files and decimal commas', () => {
    const file = parseLoggerFile('x.txt', 'Time\tTemp °C\n14.09.2026 06:00\t3,8\n');
    expect(file.headerUnit).toBe('C');
    expect(file.readings).toEqual([{ ts: '2026-09-14T06:00:00', value: 3.8 }]);
  });

  it('prefers the temperature column by header over other number columns', () => {
    const content =
      'No.,Time,Temp,Battery %\n1,2026-09-14 06:00,4.1,98\n2,2026-09-14 06:15,4.2,98\n';
    const file = parseLoggerFile('x.csv', content);
    expect(file.readings.map((reading) => reading.value)).toEqual([4.1, 4.2]);
  });

  it('joins separate date and time columns', () => {
    const file = parseLoggerFile(
      'x.csv',
      'Date,Time,Temp\n14/09/2026,06:00,4.1\n14/09/2026,06:15,4.2\n',
    );
    expect(file.readings.map((reading) => reading.ts)).toEqual([
      '2026-09-14T06:00:00',
      '2026-09-14T06:15:00',
    ]);
  });

  it('reads month-first files when a date cannot be day-first', () => {
    const file = parseLoggerFile(
      'x.csv',
      'Time,Temp\n09/13/2026 06:00,4.1\n09/14/2026 06:00,4.2\n',
    );
    expect(file.readings[0].ts).toBe('2026-09-13T06:00:00');
  });

  it('sorts rows and drops duplicates, counting them', () => {
    const content = [
      'Time,Temp',
      '2026-09-14 06:15,3.9',
      '2026-09-14 06:00,3.8',
      '2026-09-14 06:15,3.9',
    ].join('\n');
    const file = parseLoggerFile('x.csv', content);
    expect(file.readings.map((reading) => reading.ts)).toEqual([
      '2026-09-14T06:00:00',
      '2026-09-14T06:15:00',
    ]);
    expect(file.duplicates).toBe(1);
  });

  it('reads temperatures written with a sign or a unit', () => {
    const file = parseLoggerFile(
      'TL-0512.csv',
      'Time,Temp\n2026-09-14 06:00,3.8 °C\n2026-09-14 06:15,+4.0\n2026-09-14 06:30,4.1C\n2026-09-14 06:45,-1.5',
    );
    expect(file.readings.map((reading) => reading.value)).toEqual([3.8, 4.0, 4.1, -1.5]);
  });

  it('counts broken rows after the data starts', () => {
    const content = 'Time,Temp\n2026-09-14 06:00,3.8\nGARBAGE,1\n2026-09-14 06:15,3.9\n';
    expect(parseLoggerFile('x.csv', content).badRows).toBe(1);
  });

  it('finds the logger ID in the file name in any spelling', () => {
    expect(parseLoggerFile('tl0388 export.csv', '').loggerId).toBe('TL-0388');
  });

  it('returns no logger and no readings for an unrelated file', () => {
    const file = parseLoggerFile('notes.txt', 'hello world\nnothing here\n');
    expect(file.loggerId).toBeNull();
    expect(file.headerUnit).toBeNull();
    expect(file.readings).toEqual([]);
  });
});

describe('toCelsius', () => {
  it('converts Fahrenheit and rounds to 0.1', () => {
    expect(toCelsius(38.3, 'F')).toBe(3.5);
    expect(toCelsius(39, 'F')).toBe(3.9);
  });

  it('keeps Celsius and passes error readings through', () => {
    expect(toCelsius(4.14, 'C')).toBe(4.1);
    expect(toCelsius(null, 'F')).toBeNull();
  });
});
