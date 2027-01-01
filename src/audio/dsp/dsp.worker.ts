import { runJob, type Job } from './jobs';

export interface JobRequest {
  id: number;
  job: Job;
}
export interface JobResponse {
  id: number;
  channels: Float32Array<ArrayBuffer>[];
}

self.onmessage = ({ data }: MessageEvent<JobRequest>) => {
  const channels = runJob(data.job);
  const response: JobResponse = { id: data.id, channels };
  self.postMessage(response, { transfer: channels.map((channel) => channel.buffer) });
};
