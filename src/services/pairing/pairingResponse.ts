import type { RedeemOutcome } from './redeemPairingCode';
import { MAX_PAIRED_INSTANCES } from './limits';

export interface PairingHttpResponse {
  status: number;
  body: Record<string, unknown>;
}

const CODE_GONE = 'This pairing code is no longer valid. Create a new one on the relay admin page.';

/** The HTTP answer the relay gives OpenFareScraper for each pairing outcome. */
export function pairingResponse(result: RedeemOutcome): PairingHttpResponse {
  switch (result.outcome) {
    case 'paired':
      return { status: 201, body: { paired: true, name: result.instance.name } };
    case 'wrong_secret':
      return { status: 401, body: { error: 'The pairing code is wrong.' } };
    case 'no_code':
    case 'expired':
    case 'used':
    case 'locked':
      return { status: 410, body: { error: CODE_GONE } };
    case 'bad_certificate':
      return { status: 400, body: { error: result.error } };
    case 'already_paired':
      return { status: 409, body: { error: 'This client certificate is already paired.' } };
    case 'name_taken':
      return { status: 409, body: { error: 'Another paired instance has this name. Create a code with a different name.' } };
    case 'limit_reached':
      return { status: 403, body: { error: `The relay already has ${MAX_PAIRED_INSTANCES} paired instances.` } };
  }
}
