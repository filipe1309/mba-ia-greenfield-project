import { createHash } from 'node:crypto';
import { request, type IncomingHttpHeaders } from 'node:http';
import type { QuiescenceProof } from '../processing/resource-admission.types';

export interface PublicResponse {
  status: number;
  headers: IncomingHttpHeaders;
  bytes: number;
  hash: string;
}

// Test-only transport and reconciliation boundary. No production consumers.
export class StorageTestWriters {
  private readonly writers: Promise<void>[] = [];

  track(closed: Promise<void>): void {
    this.writers.push(closed);
  }

  async reconcile(
    cleanup: () => Promise<void>,
    release: (
      proof: Omit<QuiescenceProof, 'observedAt' | 'reservation'>,
    ) => Promise<void>,
    deadline: number,
  ): Promise<void> {
    await this.drain(deadline);
    try {
      await this.withDeadline(cleanup(), deadline, 'cleanup deadline');
    } catch {
      throw new Error('Retained storage claims: cleanup failed');
    }
    // This callback is reachable ONLY after all observed closes and successful
    // abort/list/delete/head/prefix reconciliation supplied by the harness.
    if (Date.now() >= deadline)
      throw new Error('Retained storage claims: release deadline');
    await this.withDeadline(
      release({
        localWriterClosed: true,
        externalWritesStopped: true,
        filesReconciled: true,
        abortConfirmed: true,
        partsAbsent: true,
        materializedBytes: 0n,
      }),
      deadline,
      'release deadline',
    );
  }

  async drain(deadline: number): Promise<void> {
    await this.withDeadline(
      Promise.all(this.writers),
      deadline,
      'writer closure deadline',
    );
  }

  private async withDeadline<T>(
    work: Promise<T>,
    deadline: number,
    reason: string,
  ): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        work,
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(
            () => reject(new Error(`Retained storage claims: ${reason}`)),
            Math.max(0, deadline - Date.now()),
          );
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
}

// Connect through Desktop's gateway without rewriting signed Host/path/query.
export async function publicRequest(
  writers: StorageTestWriters,
  url: string,
  method: string,
  body?: Buffer,
  headers: Record<string, string> = {},
): Promise<PublicResponse> {
  const original = new URL(url);
  if (original.origin !== 'http://localhost:9000')
    throw new Error('Unexpected public test origin');
  const result = new Promise<PublicResponse>((resolve, reject) => {
    let completed: PublicResponse | undefined;
    const req = request(
      {
        hostname: 'host.docker.internal',
        port: 9000,
        method,
        agent: false,
        path: original.pathname + original.search,
        headers: {
          ...headers,
          host: original.host,
          ...(body ? { 'content-length': String(body.length) } : {}),
        },
      },
      (res) => {
        const hash = createHash('sha256');
        let bytes = 0;
        res.on('data', (chunk: Buffer) => {
          bytes += chunk.length;
          hash.update(chunk);
        });
        res.on('end', () => {
          completed = {
            status: res.statusCode ?? 0,
            headers: res.headers,
            bytes,
            hash: hash.digest('hex'),
          };
        });
        res.on('error', () => {
          reject(new Error('Public storage response failed'));
          req.destroy();
        });
      },
    );
    req.setTimeout(30000, () =>
      req.destroy(new Error('Public storage request timeout')),
    );
    req.on('error', () => {
      reject(new Error('Public storage request failed'));
      req.destroy();
    });
    // Register independently BEFORE end/body I/O. An error is not close proof.
    writers.track(new Promise<void>((closed) => req.once('close', closed)));
    req.on('close', () => {
      if (completed) resolve(completed);
      else reject(new Error('Public storage writer closed without response'));
    });
    req.end(body);
  });
  return await result;
}
