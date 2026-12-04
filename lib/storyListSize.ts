export function storyListSize(value: string | string[] | undefined, batchSize: number) {
  const requested = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : batchSize;
  return Math.min(900, Math.max(batchSize, requested));
}
