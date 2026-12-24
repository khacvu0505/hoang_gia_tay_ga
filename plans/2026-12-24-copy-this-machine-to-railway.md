# The link shows the same data as this machine

Status: **committed (`f2e74f2`), live, and run by the user 24/12.** Checked from outside: login required, old demo passwords refused, database closed. Checked after a login: the same waiting lines, hóa đơn and pictures as on this machine.

## Goal (user, 24/12)

"Lấy nguyên data như này, ở local hiển thị được thế nào thì trên Railway phải được như vậy": also Drive setup, scan history, Duyệt sổ thu and the hóa đơn that are not in the sổ thu.

## What was missing on the link

- The rows: the 8 photos, 1 sổ thu page and 7 hóa đơn read from them, the CN01 folder.
- The Drive key: the app only took a path to a file. Without it no pictures, no scan, and the card says "Chưa kết nối".

## Built

1. `GOOGLE_DRIVE_KEY` = the whole text of the key file, for a server without files (`photos/drive.ts`). It wins over `GOOGLE_DRIVE_KEY_FILE`.
2. `pnpm cloud:copy` (`scripts/cloud-copy.sh`, `--dry-run` first): empties the hosted database and fills it from this machine in one transaction.
   - **Refuses while the link opens without a password** (`DEMO_LOGIN`): these are real phones, plates and names.
   - Refuses when the tables differ, and `demo1234` as password. All accounts get `CLOUD_OWNER_PASSWORD`; everybody is logged out.
   - Not copied: logins, machine keys, the system log, assistant cost.

## Good to know

- `pnpm cloud:reset` and `DEMO_LOGIN` stay for a link with sample data only.
- This machine has no sales from before December, so after the copy the link has no comparison with last month.
- Both servers scan the same Drive folder: with a reading limit above 0 on both, a new photo is read (and paid) twice.
- Two databases: after the copy, work on one is not seen on the other.
