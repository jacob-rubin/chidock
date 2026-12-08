import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

/** The parts of a GitHub Actions workflow these checks read. */
interface Step {
  id?: string;
  name?: string;
  uses?: string;
  run?: string;
  if?: string;
  'continue-on-error'?: unknown;
  with?: Record<string, unknown>;
  env?: Record<string, string>;
}

interface Job {
  name?: string;
  uses?: string;
  needs?: string | string[];
  if?: string;
  environment?: string;
  'continue-on-error'?: unknown;
  'timeout-minutes'?: number;
  permissions?: Record<string, string>;
  concurrency?: { group: string; 'cancel-in-progress': boolean };
  steps?: Step[];
}

interface Workflow {
  name: string;
  on: Record<string, unknown>;
  permissions: Record<string, string>;
  defaults?: { run?: { shell?: string } };
  jobs: Record<string, Job>;
}

enum WorkflowFile {
  Ci = 'ci.yml',
  DeployDev = 'deploy-dev.yml',
  PromoteProd = 'promote-prod.yml',
}

const WORKFLOWS_DIR = new URL('../../../../.github/workflows/', import.meta.url);
const SHELL = 'bash --noprofile --norc -euo pipefail {0}';
const CANDIDATE_URL = '${{ steps.candidate.outputs.candidate_url }}';

function load(file: WorkflowFile): Workflow {
  return parse(readFileSync(new URL(file, WORKFLOWS_DIR), 'utf8')) as Workflow;
}

const workflows = Object.fromEntries(
  Object.values(WorkflowFile).map((file) => [file, load(file)]),
) as Record<WorkflowFile, Workflow>;

function allJobs(): [string, Job][] {
  return Object.entries(workflows).flatMap(([file, workflow]) =>
    Object.entries(workflow.jobs).map(([key, job]): [string, Job] => [`${file}:${key}`, job]),
  );
}

function allSteps(): Step[] {
  return allJobs().flatMap(([, job]) => job.steps ?? []);
}

function deployJob(file: WorkflowFile.DeployDev | WorkflowFile.PromoteProd): Job {
  const job = workflows[file].jobs['deploy'];
  if (!job?.steps) throw new Error(`${file} has no deploy job steps`);
  return job;
}

/** Index of the only step whose run script contains `text`. */
function stepIndex(job: Job, text: string): number {
  const matches = (job.steps ?? []).flatMap((step, index) =>
    step.run?.includes(text) ? [index] : [],
  );
  expect(matches, text).toHaveLength(1);
  return matches[0]!;
}

function usesIndex(job: Job, action: string): number {
  return (job.steps ?? []).findIndex((step) => step.uses?.startsWith(`${action}@`));
}

describe('delivery workflows', () => {
  it('share the hardened defaults', () => {
    for (const workflow of Object.values(workflows)) {
      expect(workflow.permissions).toEqual({ contents: 'read' });
      expect(workflow.defaults?.run?.shell).toBe(SHELL);
    }
    for (const step of allSteps()) {
      if (step.uses?.startsWith('actions/checkout@')) {
        expect(step.with?.['persist-credentials']).toBe(false);
      }
    }
  });

  it('pin every action to an exact release tag', () => {
    const uses = allSteps().flatMap((step) => (step.uses ? [step.uses] : []));
    expect(uses.length).toBeGreaterThan(0);
    for (const action of uses) expect(action).toMatch(/^[\w.-]+\/[\w./-]+@v\d+\.\d+\.\d+$/);
  });

  it('pass untrusted values to scripts only through env', () => {
    for (const step of allSteps()) {
      if (step.run) expect(step.run, step.name ?? step.run).not.toContain('${{');
    }
  });

  it('grant id-token only to the two deploy jobs', () => {
    const minting = allJobs()
      .filter(([, job]) => job.permissions?.['id-token'] === 'write')
      .map(([key]) => key);
    expect(minting.sort()).toEqual(['deploy-dev.yml:deploy', 'promote-prod.yml:deploy']);
  });

  it('let pr-checks run on pull requests and from deploy-dev', () => {
    expect(Object.keys(workflows[WorkflowFile.Ci].on).sort()).toEqual([
      'pull_request',
      'workflow_call',
    ]);
    for (const [, job] of Object.entries(workflows[WorkflowFile.Ci].jobs)) {
      for (const step of job.steps ?? []) expect(step.run ?? '').not.toContain('run-deployed-e2e');
    }
  });

  it('deploy dev from main after the pull-request checks, in the development environment', () => {
    const workflow = workflows[WorkflowFile.DeployDev];
    expect(workflow.name).toBe('deploy-dev');
    expect(workflow.on).toEqual({ push: { branches: ['main'] } });
    expect(workflow.jobs['checks']?.uses).toBe('./.github/workflows/ci.yml');
    const job = deployJob(WorkflowFile.DeployDev);
    expect(job.name).toBe('deploy-dev');
    expect(job.needs).toBe('checks');
    expect(job.environment).toBe('development');
    expect(job['timeout-minutes']).toBe(45);
    expect(job.concurrency).toEqual({ group: 'deploy-dev', 'cancel-in-progress': false });
  });

  it('promote prod from version tags in the production environment', () => {
    const workflow = workflows[WorkflowFile.PromoteProd];
    expect(workflow.name).toBe('promote-prod');
    expect(workflow.on).toEqual({ push: { tags: ['v*'] } });
    const validate = workflow.jobs['validate'];
    expect(validate?.permissions).toEqual({ contents: 'read', actions: 'read' });
    expect(validate?.environment).toBeUndefined();
    const job = deployJob(WorkflowFile.PromoteProd);
    expect(job.needs).toBe('validate');
    expect(job.environment).toBe('production');
    expect(job.concurrency).toEqual({ group: 'deploy-prod', 'cancel-in-progress': false });
  });

  it('build before any credential exists and push only from dev', () => {
    const dev = deployJob(WorkflowFile.DeployDev);
    const auth = usesIndex(dev, 'google-github-actions/auth');
    expect(stepIndex(dev, 'pack.sh install')).toBeLessThan(auth);
    expect(stepIndex(dev, 'pack.sh build api')).toBeLessThan(auth);
    expect(stepIndex(dev, 'pack.sh build refresh-job')).toBeLessThan(auth);
    expect(stepIndex(dev, 'docker push')).toBeGreaterThan(auth);

    for (const [, job] of Object.entries(workflows[WorkflowFile.PromoteProd].jobs)) {
      for (const step of job.steps ?? []) {
        expect(step.run ?? '').not.toMatch(/pack|docker push|run-deployed-e2e/);
        expect(step.uses ?? '').not.toMatch(/pack|upload-artifact/);
      }
    }
  });

  for (const file of [WorkflowFile.DeployDev, WorkflowFile.PromoteProd] as const) {
    it(`moves ${file} traffic only after the candidate passes every check`, () => {
      const job = deployJob(file);
      const previous = stepIndex(job, 'deploy.sh previous');
      const candidate = stepIndex(job, 'deploy.sh candidate');
      const refresh = stepIndex(job, 'deploy.sh refresh');
      const smoke = stepIndex(job, 'pnpm --filter @chidock/api smoke');
      const promote = stepIndex(job, 'deploy.sh promote');
      const checks = [smoke];
      if (file === WorkflowFile.DeployDev) checks.push(stepIndex(job, 'run-deployed-e2e.sh'));

      expect(previous).toBeLessThan(candidate);
      expect(candidate).toBeLessThan(refresh);
      expect(job.steps![candidate]!.id).toBe('candidate');
      for (const check of checks) {
        expect(check).toBeGreaterThan(refresh);
        expect(check).toBeLessThan(promote);
        expect(job.steps![check]!.env?.['API_URL']).toBe(CANDIDATE_URL);
      }
      // A failed step stops the job, so no step may opt out of that before traffic moves.
      expect(job.if).toBeUndefined();
      expect(job['continue-on-error']).toBeUndefined();
      for (const step of job.steps!) {
        expect(step.if, step.name).toBeUndefined();
        expect(step['continue-on-error'], step.name).toBeUndefined();
      }
    });
  }

  it('publish the tested pair only after dev traffic moves', () => {
    const job = deployJob(WorkflowFile.DeployDev);
    const upload = usesIndex(job, 'actions/upload-artifact');
    expect(upload).toBeGreaterThan(stepIndex(job, 'deploy.sh promote'));
    expect(job.steps![upload]!.with).toMatchObject({
      name: 'dev-images-${{ env.COMMIT_SHA }}',
      'retention-days': 90,
      overwrite: true,
      'if-no-files-found': 'error',
    });
  });
});
