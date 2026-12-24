import { branchOn } from '../catalog/branch-on.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { localDate } from '../summary/summary.service.js';
import type { Lookup } from './parse.js';

/** Codes a punch row may use: each person's and branch's own code, plus the other codes and Vào / Ra words saved later. */
export async function loadLookup(prisma: PrismaService): Promise<Lookup> {
  const [staff, branches, aliases, words] = await Promise.all([
    prisma.staff.findMany({ select: { id: true, code: true, branchId: true, moves: { select: { date: true, fromBranchId: true } } } }),
    prisma.branch.findMany({ select: { id: true, code: true } }),
    prisma.codeAlias.findMany({ select: { kind: true, code: true, staffId: true, branchId: true } }),
    prisma.typeWord.findMany({ select: { word: true, type: true } }),
  ]);
  const staffById = new Map(
    staff.map((s) => {
      const moves = s.moves.map((m) => ({ date: m.date, fromBranch: m.fromBranchId }));
      return [s.id, { id: s.id, branchId: s.branchId, ...(moves.length && { branchAt: (at: Date) => branchOn({ branch: s.branchId, moves }, localDate(at)).now }) }];
    }),
  );
  const out: Lookup = { staff: new Map(), branches: new Map(), words: new Map(words.map((w) => [w.word, w.type])) };
  for (const a of aliases) {
    const person = a.staffId === null ? undefined : staffById.get(a.staffId);
    if (a.kind === 'staff' && person) out.staff.set(a.code, person);
    if (a.kind === 'branch' && a.branchId !== null) out.branches.set(a.code, a.branchId);
  }
  // Own codes last: they win if a code was ever saved as both.
  for (const s of staff) out.staff.set(s.code, staffById.get(s.id)!);
  for (const b of branches) out.branches.set(b.code, b.id);
  return out;
}
