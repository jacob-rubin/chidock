import { describe, expect, it } from 'vitest';

import { E2E_FAILURE_NAME, FailureCode } from '../../src/failure.js';
import {
  SAFE_REPORTER_LINE,
  SafeReporter,
  type ReportedError,
  type ReportedModule,
  type ReportedTestCase,
} from '../../src/reporter.js';
import { Scenario } from '../../src/scenario.js';
import { LEAKY_TEXT, expectNoLeaks } from './helpers.js';

const leakyAssertion: ReportedError & Record<string, unknown> = {
  name: 'AssertionError',
  message: `expected ${LEAKY_TEXT} to equal 200`,
  stack: `AssertionError: ${LEAKY_TEXT}\n    at api.test.ts:10:5`,
  diff: LEAKY_TEXT,
  actual: LEAKY_TEXT,
  expected: '200',
};

function coded(code: string, extra: Record<string, unknown> = {}): ReportedError {
  return {
    name: E2E_FAILURE_NAME,
    message: code,
    stack: `E2eFailure: ${code}\n${LEAKY_TEXT}`,
    ...extra,
  } as ReportedError;
}

function testCase(name: string, state: string, errors?: ReportedError[]): ReportedTestCase {
  return { name, result: () => ({ state, errors }) };
}

function testModule(
  errors: ReportedError[] = [],
  suiteErrors: ReportedError[] = [],
): ReportedModule {
  return {
    errors: () => errors,
    children: {
      *allSuites() {
        yield { errors: () => suiteErrors };
      },
    },
  };
}

function capture(): { lines: string[]; reporter: SafeReporter } {
  const lines: string[] = [];
  return { lines, reporter: new SafeReporter((line) => lines.push(line)) };
}

describe('SafeReporter', () => {
  it('reports a passing scenario by name', () => {
    const { lines, reporter } = capture();
    reporter.onTestCaseResult(testCase(Scenario.Trip, 'passed'));
    expect(lines).toEqual(['PASS trip']);
  });

  it('reports the first known failure code', () => {
    const { lines, reporter } = capture();
    reporter.onTestCaseResult(
      testCase(Scenario.StationById, 'failed', [
        leakyAssertion,
        coded(FailureCode.SnapshotChanged),
      ]),
    );
    expect(lines).toEqual(['FAIL station-by-id: SNAPSHOT_CHANGED']);
  });

  it('reports other failures without any error text', () => {
    const { lines, reporter } = capture();
    reporter.onTestCaseResult(testCase(Scenario.Trip, 'failed', [leakyAssertion]));
    reporter.onTestCaseResult(testCase(Scenario.Trip, 'failed', [coded(LEAKY_TEXT)]));
    reporter.onTestCaseResult(testCase(Scenario.Trip, 'failed', [coded('NOT_A_CODE')]));
    expect(lines).toEqual(['FAIL trip', 'FAIL trip', 'FAIL trip']);
  });

  it('fails skipped and pending scenarios as not run', () => {
    const { lines, reporter } = capture();
    reporter.onTestCaseResult(testCase(Scenario.Validation, 'skipped'));
    reporter.onTestCaseResult(testCase(Scenario.Validation, 'pending'));
    expect(lines).toEqual(['FAIL validation: NOT_RUN', 'FAIL validation: NOT_RUN']);
  });

  it('replaces unknown test names', () => {
    const { lines, reporter } = capture();
    reporter.onTestCaseResult(testCase(`GET ${LEAKY_TEXT}`, 'passed'));
    expect(lines).toEqual(['PASS unnamed']);
  });

  it('reports module and suite errors as setup failures', () => {
    const { lines, reporter } = capture();
    reporter.onTestModuleEnd(testModule());
    reporter.onTestModuleEnd(testModule([coded(FailureCode.TokenMintFailed)]));
    reporter.onTestModuleEnd(testModule([], [leakyAssertion]));
    expect(lines).toEqual(['FAIL setup: TOKEN_MINT_FAILED', 'FAIL setup: SETUP_FAILED']);
  });

  it('reports unhandled errors and empty runs as setup failures', () => {
    const { lines, reporter } = capture();
    reporter.onTestRunEnd([testModule()], []);
    reporter.onTestRunEnd([testModule()], [leakyAssertion]);
    reporter.onTestRunEnd([], []);
    expect(lines).toEqual(['FAIL setup: SETUP_FAILED', 'FAIL setup: SETUP_FAILED']);
  });

  it('only ever writes safe lines', () => {
    const { lines, reporter } = capture();
    for (const scenario of Object.values(Scenario)) {
      reporter.onTestCaseResult(testCase(scenario, 'passed'));
      reporter.onTestCaseResult(testCase(scenario, 'failed', [leakyAssertion]));
      reporter.onTestCaseResult(testCase(scenario, 'failed', [coded(FailureCode.InvalidBody)]));
    }
    reporter.onTestCaseResult(testCase(LEAKY_TEXT, 'failed', [leakyAssertion]));
    reporter.onTestModuleEnd(testModule([leakyAssertion], [leakyAssertion]));
    reporter.onTestRunEnd([], [leakyAssertion]);
    expect(lines.length).toBeGreaterThan(Object.values(Scenario).length);
    for (const line of lines) expect(line).toMatch(SAFE_REPORTER_LINE);
    expectNoLeaks(lines.join('\n'));
  });
});
