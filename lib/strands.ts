import type { Job } from "./types.ts";

export type Node = { job: Job; children: Node[] };
export type Strand = { id: string; dye: number; roots: Node[]; last: number };

export function buildStrands(jobs: Job[]): Strand[] {
  const nodes = new Map(jobs.map((job) => [job.id, { job, children: [] } as Node]));
  const strands = new Map<string, Strand>();
  for (const job of [...jobs].sort((a, b) => a.createdAt - b.createdAt)) {
    let s = strands.get(job.strand);
    if (!s) strands.set(job.strand, (s = { id: job.strand, dye: job.dye, roots: [], last: 0 }));
    s.last = Math.max(s.last, job.createdAt);
    const parent = job.parent ? nodes.get(job.parent) : undefined;
    (parent ? parent.children : s.roots).push(nodes.get(job.id)!);
  }
  return [...strands.values()].sort((a, b) => b.last - a.last);
}

/** Quita una pieza y cose sus continuaciones a la pieza anterior. */
export function removePiece(jobs: Job[], id: string): Job[] {
  const gone = jobs.find((j) => j.id === id);
  return jobs.filter((j) => j.id !== id).map((j) => (j.parent === id ? { ...j, parent: gone?.parent } : j));
}
