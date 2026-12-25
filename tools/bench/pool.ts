/** Work for all cores but one: each thread runs the same file again and gets one job after the other. */
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';

/** Threads when nobody says how many: one core stays free. */
export const threads = (asked: number): number => (asked > 0 ? asked : Math.max(1, availableParallelism() - 1));

/** The answers in the order of the jobs. `file` = the `import.meta.url` of the command, which calls `serve` in a thread. */
export async function pool<Job, Answer>(file: string, jobs: readonly Job[], workers: number, told?: (done: number) => void): Promise<Answer[]> {
  const answers: Answer[] = [];
  let next = 0;
  let done = 0;
  await Promise.all(
    Array.from({ length: Math.min(threads(workers), jobs.length) }, () => new Promise<void>((resolve, reject) => {
      const worker = new Worker(new URL(file), { argv: process.argv.slice(2) });
      let mine = -1;
      const give = (): void => {
        if (next >= jobs.length) {
          worker.postMessage(null);
          return;
        }
        mine = next++;
        worker.postMessage({ job: jobs[mine] });
      };
      worker.on('message', (answer: Answer) => {
        answers[mine] = answer;
        told?.(++done);
        give();
      });
      worker.on('error', reject);
      worker.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`a thread ended with ${code}`))));
      give();
    })),
  );
  return answers;
}

export const inThread = !isMainThread;

/** In a thread: does one job after the other until there is none left. */
export function serve<Job, Answer>(work: (job: Job) => Answer | Promise<Answer>): void {
  parentPort?.on('message', async (m: { job: Job } | null) => {
    if (m === null) parentPort?.close();
    else parentPort?.postMessage(await work(m.job));
  });
}
