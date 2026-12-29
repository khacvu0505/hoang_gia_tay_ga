// Under "no revenue yet" on Tổng quan and Kinh doanh: the one thing to do next, for the person who is looking.
import { go } from '../App';
import { mayOpen, useMe } from '../auth/auth';

export function NextStep({ waiting }: { /** Lines that wait to be approved. */ waiting: number }) {
  const { role } = useMe();
  if (waiting) return <a onClick={() => go('ledger')}>Duyệt sổ thu</a>;
  if (mayOpen(role, 'sources')) return <a onClick={() => go('sources')}>Nối nhóm Telegram</a>;
  return <>Hãy nhờ chủ công ty nối nhóm Telegram của chi nhánh.</>;
}
