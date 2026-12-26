// Any name on any page can open that person's attendance history (the drawer lives in App).
import { createContext, useContext, type ReactNode } from 'react';

export const OpenStaffCtx = createContext<(staffId: number, /** YYYY-MM; else the newest days */ month?: string) => void>(() => {});

/** The month a name on this page opens, when the name itself does not say; empty = the newest days. */
export const StaffMonthCtx = createContext('');

export function StaffLink({ id, month, children }: { id: number; month?: string; children: ReactNode }) {
  const open = useContext(OpenStaffCtx);
  const pageMonth = useContext(StaffMonthCtx);
  return (
    <button
      type="button"
      className="hg-b hg-name"
      onClick={(e) => {
        e.stopPropagation(); // inside a clickable table row, open the person, not the row
        open(id, month ?? pageMonth);
      }}
      title="Xem lịch sử chấm công"
    >
      {children}
    </button>
  );
}
