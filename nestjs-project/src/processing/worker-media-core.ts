import { MediaCore } from '../media/media-core';
import { LocalMediaFiles } from '../media/media-files';
import { MediaProcess } from '../media/media-process';
import type { DurableProcessingPermit } from './durable-processing-permit';

/** Factory: each attempt gets a runner bound to its OWN durable writer owner,
 * not a mutable global/current-attempt pointer or a replacement media core. */
export class WorkerMediaCore {
  constructor(
    private readonly process: MediaProcess,
    private readonly files: LocalMediaFiles,
    private readonly pixelFormats: ReadonlySet<string>,
  ) {}

  create(permit: DurableProcessingPermit): MediaCore {
    return new MediaCore(
      {
        run: async (command, _guard, signal) =>
          await permit.run(command, this.process, this.files, signal),
      },
      this.files,
      this.pixelFormats,
    );
  }
}
