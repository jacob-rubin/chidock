/** Cloud Deploy verification: refresh, authenticated smoke, then the dev-only e2e suite. */

export enum DeployTarget {
  Dev = 'chidock-dev',
  Prod = 'chidock-prod',
}

/** Matches EP-12's SafeReporter output; any other child line may hold request data. */
export const SAFE_E2E_LINE = /^(PASS|FAIL) [a-z0-9-]+(: [A-Z_]+)?$/;

export interface E2eResult {
  exitCode: number;
  /** Combined stdout and stderr lines from the child process. */
  lines: string[];
}

export interface VerifyDeps {
  /** Executes a Cloud Run job by full resource name and resolves once the execution succeeds. */
  runRefreshJob: (jobName: string) => Promise<void>;
  runSmoke: (env: Record<string, string>) => Promise<number>;
  runE2e: (env: Record<string, string>) => Promise<E2eResult>;
  write: (line: string) => void;
}

enum VerifyEnv {
  Project = 'CLOUD_RUN_PROJECT',
  Location = 'CLOUD_RUN_LOCATION',
  ServiceUrls = 'CLOUD_RUN_SERVICE_URLS',
  Target = 'CLOUD_DEPLOY_TARGET',
  Release = 'CLOUD_DEPLOY_RELEASE',
  AppId = 'FIREBASE_IOS_APP_ID',
  SmokeServiceAccount = 'SMOKE_SERVICE_ACCOUNT',
}

const REFRESH_JOB = 'station-refresh';
const SMOKE_MAX_SNAPSHOT_AGE_SECONDS = '600';
const RELEASE = /^chidock-([0-9a-f]{40})$/;
const TARGETS = new Set<string>(Object.values(DeployTarget));

function isSingleHttpsUrl(value: string): boolean {
  return !value.includes(',') && URL.canParse(value) && new URL(value).protocol === 'https:';
}

const VALID: Record<VerifyEnv, (value: string) => boolean> = {
  [VerifyEnv.Project]: () => true,
  [VerifyEnv.Location]: () => true,
  [VerifyEnv.ServiceUrls]: isSingleHttpsUrl,
  [VerifyEnv.Target]: (value) => TARGETS.has(value),
  [VerifyEnv.Release]: (value) => RELEASE.test(value),
  [VerifyEnv.AppId]: () => true,
  [VerifyEnv.SmokeServiceAccount]: () => true,
};

/** Reports the error class and numeric or short code only; SDK messages can carry URLs. */
function errorKind(error: unknown): string {
  const name = error instanceof Error ? error.name : 'unknown error';
  const code = (error as { code?: unknown } | null)?.code;
  const safe =
    typeof code === 'number' || (typeof code === 'string' && /^[A-Z_]{1,32}$/.test(code));
  return safe ? `${name} (code ${String(code)})` : name;
}

export async function runCloudDeployVerification(
  env: Record<string, string | undefined>,
  deps: VerifyDeps,
): Promise<number> {
  const values = {} as Record<VerifyEnv, string>;
  const invalid: string[] = [];
  for (const name of Object.values(VerifyEnv)) {
    const value = env[name]?.trim() ?? '';
    if (value === '' || !VALID[name](value)) invalid.push(name);
    values[name] = value;
  }
  if (invalid.length > 0) {
    deps.write(`FAIL config: invalid or missing ${invalid.join(', ')}`);
    return 1;
  }

  const project = values[VerifyEnv.Project];
  const location = values[VerifyEnv.Location];
  try {
    await deps.runRefreshJob(`projects/${project}/locations/${location}/jobs/${REFRESH_JOB}`);
  } catch (error) {
    deps.write(`FAIL refresh: ${errorKind(error)}`);
    return 1;
  }
  deps.write('PASS refresh');

  const shared = {
    API_URL: values[VerifyEnv.ServiceUrls],
    GCP_PROJECT_ID: project,
    FIREBASE_IOS_APP_ID: values[VerifyEnv.AppId],
    SMOKE_SERVICE_ACCOUNT: values[VerifyEnv.SmokeServiceAccount],
  };
  const smokeExit = await deps.runSmoke({
    ...shared,
    SMOKE_EXPECT_APP_CHECK: 'true',
    SMOKE_MAX_SNAPSHOT_AGE_SECONDS,
  });
  if (smokeExit !== 0) return smokeExit;

  // The e2e suite reads dev Firestore; prod verification stops at smoke.
  if (values[VerifyEnv.Target] !== DeployTarget.Dev) return 0;

  const sha = RELEASE.exec(values[VerifyEnv.Release])![1]!;
  const result = await deps.runE2e({
    ...shared,
    CLOUD_RUN_LOCATION: location,
    APP_VERSION: sha,
  });
  let reportedFailure = false;
  for (const line of result.lines) {
    if (!SAFE_E2E_LINE.test(line)) continue;
    if (line.startsWith('FAIL')) reportedFailure = true;
    deps.write(line);
  }
  if (result.exitCode === 0 && !reportedFailure) return 0;
  if (!reportedFailure) deps.write('FAIL e2e: suite failed');
  return 1;
}
