/** Shape returned by get_admin_usage (migration 038). */
export interface GuestUser {
  guest: number;
  user: number;
}

export interface UsageFunnel {
  visited: number;
  tried: number;
  started: number;
  finished: number;
  signedUp: number;
}

export interface UsageReport {
  trackingSince: string | null;
  signups: number;
  visitors: number;
  returningVisitors: number;
  activeUsers: number;
  returningUsers: number;
  practised: GuestUser;
  mocksStarted: GuestUser;
  mocksFinished: GuestUser;
  mocksPassed: GuestUser;
  mockTakers: number;
  mocksPerPerson: Record<string, number>;
  funnel: UsageFunnel;
  byState: {
    state: string | null;
    visitors: number;
    practised: number;
    finished: number;
    passed: number;
  }[];
}

export const USAGE_PERIODS = [1, 7, 30] as const;
export type UsagePeriod = (typeof USAGE_PERIODS)[number];
export type UsageByPeriod = Record<UsagePeriod, UsageReport>;

/** Whole percentage, or null when there is nothing to divide by ("no data" is not 0%). */
export function rate(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 100) : null;
}

export const sumBoth = (n: GuestUser): number => n.guest + n.user;

/** Mocks per person with one decimal, null when nobody finished one. */
export function mocksPerTaker(report: UsageReport): number | null {
  if (report.mockTakers === 0) return null;
  return Math.round((sumBoth(report.mocksFinished) / report.mockTakers) * 10) / 10;
}

export interface FunnelStep {
  label: string;
  count: number;
  ofVisitors: number | null;
  /** null for the first step and for signup, which can happen at any point. */
  ofPrevious: number | null;
}

export function funnelSteps(f: UsageFunnel): FunnelStep[] {
  const nested: [string, number][] = [
    ["Visited", f.visited],
    ["Answered a question or started a mock", f.tried],
    ["Started a mock test", f.started],
    ["Finished a mock test", f.finished]
  ];
  return [
    ...nested.map(([label, count], i) => ({
      label,
      count,
      ofVisitors: rate(count, f.visited),
      ofPrevious: i === 0 ? null : rate(count, nested[i - 1][1])
    })),
    {
      label: "Signed up (at any point)",
      count: f.signedUp,
      ofVisitors: rate(f.signedUp, f.visited),
      ofPrevious: null
    }
  ];
}

/** PostgREST / Postgres codes for "that function or table does not exist yet". */
export function isMissingMigration(error: { code?: string } | null): boolean {
  return ["PGRST202", "PGRST205", "42883", "42P01"].includes(error?.code ?? "");
}
