export function currentMonthString(): string {
  return new Date().toISOString().slice(0, 7);
}

export function lastMonthString(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
    .toISOString()
    .slice(0, 7);
}
