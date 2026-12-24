// Any name on any page can open that person's attendance history (the drawer lives in App).
import { createContext, useContext, type ReactNode } from 'react';

export const OpenStaffCtx = createContext<(staffId: number) => void>(() => {});

export function StaffLink({ id, children }: { id: number; children: ReactNode }) {
  const open = useContext(OpenStaffCtx);
  return (
    <button
      type="button"
      className="hg-b hg-name"
      onClick={(e) => {
        e.stopPropagation(); // inside a clickable table row, open the person, not the row
        open(id);
      }}
      title="Xem lịch sử chấm công"
    >
      {children}
    </button>
  );
}
