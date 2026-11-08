import { E2eFailure, FailureCode } from './failure.js';

export interface AppCheckConfig {
  appId: string;
  projectId: string;
  serviceAccount: string;
}

export interface DeployedConfig {
  apiUrl: URL;
  projectId: string;
  appVersion: string;
  appCheck: AppCheckConfig;
}

export enum DeployedEnv {
  ApiUrl = 'API_URL',
  ProjectId = 'GCP_PROJECT_ID',
  Location = 'CLOUD_RUN_LOCATION',
  AppId = 'FIREBASE_IOS_APP_ID',
  SmokeServiceAccount = 'SMOKE_SERVICE_ACCOUNT',
  AppVersion = 'APP_VERSION',
}

/** The suite runs only against dev, which lives in this region. */
export const DEV_LOCATION = 'us-central1';

const FULL_COMMIT_SHA = /^[0-9a-f]{40}$/;

/** Carries variable names only, never their values. */
export class DeployedConfigError extends E2eFailure {
  constructor(readonly variables: readonly string[]) {
    super(FailureCode.ConfigInvalid);
  }
}

function isHttpsUrl(value: string): boolean {
  return URL.canParse(value) && new URL(value).protocol === 'https:';
}

const VALID: Record<DeployedEnv, (value: string) => boolean> = {
  [DeployedEnv.ApiUrl]: isHttpsUrl,
  [DeployedEnv.ProjectId]: () => true,
  [DeployedEnv.Location]: (value) => value === DEV_LOCATION,
  [DeployedEnv.AppId]: () => true,
  [DeployedEnv.SmokeServiceAccount]: () => true,
  [DeployedEnv.AppVersion]: (value) => FULL_COMMIT_SHA.test(value),
};

export function loadDeployedConfig(env: Record<string, string | undefined>): DeployedConfig {
  const values = {} as Record<DeployedEnv, string>;
  const invalid: string[] = [];
  for (const name of Object.values(DeployedEnv)) {
    const value = env[name]?.trim() ?? '';
    if (value === '' || !VALID[name](value)) invalid.push(name);
    values[name] = value;
  }
  if (invalid.length > 0) throw new DeployedConfigError(invalid);

  const projectId = values[DeployedEnv.ProjectId];
  return {
    apiUrl: new URL(values[DeployedEnv.ApiUrl]),
    projectId,
    appVersion: values[DeployedEnv.AppVersion],
    appCheck: {
      appId: values[DeployedEnv.AppId],
      projectId,
      serviceAccount: values[DeployedEnv.SmokeServiceAccount],
    },
  };
}
