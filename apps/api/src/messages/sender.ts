// The way out to the customer. Only this file changes when the OA exists.
import { Injectable } from '@nestjs/common';

export type Outgoing = { phone: string; template: string; /** Ours, the same for the same row: Zalo then refuses a second one. */ trackingId: string };
export type Outcome = { ok: true; zaloId: string | null } | { ok: false; reason: string };

export abstract class Sender {
  /** Marks every row this sender writes. Trial rows and real rows do not see each other. */
  abstract readonly trial: boolean;
  /** `ok: false` = surely not sent. Throws when nobody knows (no answer): such a row is never sent again. */
  abstract send(message: Outgoing): Promise<Outcome>;
}

/** Chạy thử: everything happens as it will, but nothing leaves the app. */
@Injectable()
export class TrialSender extends Sender {
  readonly trial = true;
  async send(): Promise<Outcome> {
    return { ok: true, zaloId: null };
  }
}
