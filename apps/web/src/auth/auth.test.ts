import { expect, it } from 'vitest';
import { MANAGER_PAGES, mayOpen } from './auth';

it('a store manager opens only the daily pages, the owner everything', () => {
  expect(MANAGER_PAGES[0]).toBe('upload');
  expect(['overview', 'sales', 'catalog', 'rules', 'users', 'notifications', 'sources', 'kpi-targets', 'closures'].some((p) => mayOpen('manager', p))).toBe(false);
  expect(['upload', 'errors', 'ledger', 'attendance'].every((p) => mayOpen('manager', p))).toBe(true);
  expect(mayOpen('owner', 'users')).toBe(true);
});
