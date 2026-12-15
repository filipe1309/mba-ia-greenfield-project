import type { FilesystemCapacityService } from '../processing/filesystem-capacity.service';
import type { ResourceTarget } from '../processing/resource-admission.types';
import type { MediaIoGuard } from './media-process';

export interface MediaCapacityFloor {
  target: ResourceTarget;
  minimumAvailableBytes: bigint;
}

/** Monitoring ONLY, not admission. Floors must come from the future locked
 * conservative ledger projection including remaining growth/headroom. Passing
 * this check does NOT establish an output bound, claim or quiescence proof. */
export class MediaResourceGuard implements MediaIoGuard {
  private readonly floors: readonly MediaCapacityFloor[];
  constructor(
    private readonly filesystem: Pick<FilesystemCapacityService, 'inspect'>,
    floors: readonly MediaCapacityFloor[],
    private readonly isCurrent: (signal: AbortSignal) => Promise<boolean>,
  ) {
    if (
      !floors.length ||
      floors.some((floor) => floor.minimumAvailableBytes <= 0n)
    )
      throw new Error('Explicit media capacity floors required');
    this.floors = floors.map((floor) => ({
      ...floor,
      target: { ...floor.target },
    }));
  }
  async check(signal: AbortSignal): Promise<void> {
    try {
      if (signal.aborted || !(await this.isCurrent(signal))) throw new Error();
      for (const { target, minimumAvailableBytes } of this.floors) {
        const state = await this.filesystem.inspect(target);
        if (
          signal.aborted ||
          state.device !== target.expectedDevice ||
          state.uid !== target.expectedUid ||
          state.availableBytes < minimumAvailableBytes
        )
          throw new Error();
      }
      if (signal.aborted || !(await this.isCurrent(signal))) throw new Error();
    } catch {
      throw new Error('Media resource check failed');
    }
  }
}
