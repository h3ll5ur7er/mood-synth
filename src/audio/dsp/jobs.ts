import type { AtmosphereId } from '../../catalog/atmospheres';
import { KITS, type Kit, type KitId } from '../../catalog/kits';
import { SAMPLES, type SampleId } from '../../catalog/samples';
import type { DrumVoice } from '../../core/channels';
import { renderAtmosphere } from './atmospheres';
import { renderDrum } from './drums';
import { renderInstrument } from './instruments';
import type { Channels } from './primitives';
import { renderImpulse } from './space';

/** Everything the sound bank can ask for. Jobs are plain data, so they can cross into a worker. */
export type Job =
  | { type: 'instrument'; id: SampleId; root: number; sampleRate: number }
  | { type: 'drum'; kit: KitId; voice: DrumVoice; sampleRate: number }
  | { type: 'atmosphere'; id: AtmosphereId; sampleRate: number }
  | { type: 'impulse'; size: number; sampleRate: number };

export function runJob(job: Job): Channels {
  switch (job.type) {
    case 'instrument':
      return renderInstrument(SAMPLES[job.id], job.root, job.sampleRate);
    case 'drum':
      return renderDrum(KITS[job.kit] as Kit, job.voice, job.sampleRate);
    case 'atmosphere':
      return renderAtmosphere(job.id, job.sampleRate);
    case 'impulse':
      return renderImpulse(job.size, job.sampleRate);
  }
}

export const jobKey = (job: Job): string => Object.values(job).join(':');
