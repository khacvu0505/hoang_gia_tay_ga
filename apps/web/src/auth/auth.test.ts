import { expect, it } from 'vitest';
import { ACCOUNTANT_PAGES, mayOpen } from './auth';

it('a kế toán opens the daily pages of every branch, not the settings of the system; the owner opens everything', () => {
  expect(ACCOUNTANT_PAGES[0]).toBe('overview');
  expect(['overview', 'attendance', 'sales', 'customers', 'upload', 'ledger', 'catalog', 'closures'].every((p) => mayOpen('accountant', p))).toBe(true);
  expect(['users', 'sources', 'log', 'rules', 'kpi-targets', 'notifications'].some((p) => mayOpen('accountant', p))).toBe(false);
  expect(mayOpen('owner', 'users')).toBe(true);
});
