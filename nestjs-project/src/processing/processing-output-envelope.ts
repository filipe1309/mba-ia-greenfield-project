/** TD-12 approves ceil(1.02 I)+64MiB for REMUX only. MediaCore always encodes:
 * its approved initial estimate additionally needs trusted D/W/H/FPS/bitrate.
 * 8I/D substitutes source bitrate, NOT geometry or duration. HEAD alone cannot
 * evaluate that formula. An enforced cap prevents overflow, but does not make
 * an arbitrary planning number an approved conservative encode estimate. */
export class ProcessingEnvelopeDecisionRequired extends Error {
  constructor() {
    super(
      'TD-12 encode envelope requires trusted probe metadata before full staging, or an explicitly approved input-only encode fallback',
    );
  }
}

export interface ProcessingOutputEnvelope {
  estimate(inputBytes: bigint): bigint;
}

export class Td12ProcessingEnvelope implements ProcessingOutputEnvelope {
  estimate(inputBytes: bigint): bigint {
    if (typeof inputBytes !== 'bigint' || inputBytes <= 0n)
      throw new Error('Invalid original size');
    throw new ProcessingEnvelopeDecisionRequired();
  }
}
