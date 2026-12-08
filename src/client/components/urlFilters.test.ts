import { carry, fixUrl, periodProblem } from './urlFilters.ts';

const fix = (query: string, options: Parameters<typeof fixUrl>[1] = {}) => {
  const { params, notes } = fixUrl(new URLSearchParams(query), options);
  return { query: params.toString(), notes };
};

describe('periodProblem', () => {
  it('accepts both dates or neither, like the API', () => {
    expect(periodProblem(null, null)).toBeNull();
    expect(periodProblem('2026-09-14', '2026-09-20')).toBeNull();
    expect(periodProblem('2025-09-20', '2026-09-20')).toBeNull(); // 366 days, both counted
  });

  it('says what is wrong, in plain words', () => {
    expect(periodProblem('2026-09-14', null)).toBe('choose both dates');
    expect(periodProblem('2026-09-14', '2026-09-31')).toBe('those are not real dates');
    expect(periodProblem('2026-9-14', '2026-09-20')).toBe('those are not real dates');
    expect(periodProblem('2026-09-20', '2026-09-14')).toBe('the first date is after the last');
    expect(periodProblem('2025-09-19', '2026-09-20')).toBe('choose at most 366 days');
  });
});

describe('fixUrl', () => {
  it('leaves a good URL alone', () => {
    expect(fix('from=2026-09-14&to=2026-09-20&branch=Haifa', { branches: ['Haifa'] })).toEqual({
      query: 'from=2026-09-14&to=2026-09-20&branch=Haifa',
      notes: [],
    });
  });

  it('drops dates that cannot be shown, says why, and keeps the rest', () => {
    expect(fix('from=2025-01-01&to=2026-09-20&status=red')).toEqual({
      query: 'status=red',
      notes: ["Those dates can't be shown: choose at most 366 days. Showing the last 7 days."],
    });
  });

  it('writes a branch the way it is stored, whatever the case or spacing', () => {
    expect(fix('branch=%20haifa', { branches: ['Haifa', 'Tel Aviv'] })).toEqual({
      query: 'branch=Haifa',
      notes: [],
    });
    expect(fix('branch=tel++aviv', { branches: ['Haifa', 'Tel Aviv'] }).query).toBe(
      'branch=Tel+Aviv',
    );
  });

  it('drops a branch that does not exist and says so', () => {
    expect(fix('branch=Nowhere', { branches: ['Haifa'] })).toEqual({
      query: '',
      notes: ['There is no branch called "Nowhere". Showing all branches.'],
    });
  });

  it('leaves the branch alone until the branches are known', () => {
    expect(fix('branch=Nowhere').query).toBe('branch=Nowhere');
  });

  it('drops a choice the page does not offer, and the default one, without a note', () => {
    const choices = { status: ['red', 'amber', 'grey', 'green'] };
    expect(fix('status=purple', { choices })).toEqual({ query: '', notes: [] });
    expect(fix('times=all', { choices: { times: ['over', 'door'] } }).query).toBe('');
  });
});

describe('carry', () => {
  it('passes on only the filters the next page shares', () => {
    expect(carry('?from=2026-09-14&to=2026-09-20&branch=Haifa&status=red')).toBe(
      '?from=2026-09-14&to=2026-09-20&branch=Haifa',
    );
    expect(carry('?times=over')).toBe('');
  });
});
