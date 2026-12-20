import type { Prisma } from '../generated/prisma/client.js';

/**
 * Waits for a lock that is released when the transaction ends, so two jobs with the same key run one at a time.
 * Uses $executeRaw: pg_advisory_xact_lock returns "void", which $queryRaw cannot read.
 */
export async function lockFor(tx: Prisma.TransactionClient, key: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
}
