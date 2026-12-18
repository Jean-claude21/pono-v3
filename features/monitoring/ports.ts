/** A check of one of Pono's dependencies, run when the administrator looks (never on a timer). */
export interface HealthCheck {
  readonly name: 'database' | 'sandbox_host' | 'code_host' | 'database_host';
  check(): Promise<void>;
}

/** What the sandbox host says Pono's instances cost this month, in micro-dollars. */
export interface SpendSource {
  monthSpend(now: Date): Promise<Map<string, number>>;
  readonly monthlyCapMicros: number;
}

/** What a project database consumed, as its host measures it. */
export interface DatabaseUsageSource {
  usage(id: string): Promise<{ computeHours: number; storageGb: number; periodEnd: Date | null }>;
}

/** Every sandbox instance and its project (kept after the sandbox stops). */
export type InstancesSource = () => Promise<
  { externalId: string; projectId: string; projectSlug: string; accountId: string }[]
>;
