export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required configuration: ${name}`);
  return value;
}

export function numberEnv(name: string, fallback: number): number {
  return Number(process.env[name] ?? fallback);
}
