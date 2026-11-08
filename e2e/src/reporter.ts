import { E2E_FAILURE_NAME, FailureCode, isFailureCode } from './failure.js';
import { isScenario } from './scenario.js';

/** Every line the reporter writes matches this; EP-13's adapter drops anything else. */
export const SAFE_REPORTER_LINE = /^(PASS|FAIL) [a-z0-9-]+(: [A-Z_]+)?$/;

const SETUP = 'setup';
const UNNAMED = 'unnamed';

enum TestState {
  Passed = 'passed',
  Failed = 'failed',
}

/** Structural subsets of Vitest's reporter objects, so tests can pass plain fakes. */
export interface ReportedError {
  name?: string;
  message?: string;
}

export interface ReportedTestCase {
  readonly name: string;
  result(): { readonly state: string; readonly errors?: ReadonlyArray<ReportedError> | undefined };
}

export interface ReportedSuite {
  errors(): ReadonlyArray<ReportedError>;
}

export interface ReportedModule extends ReportedSuite {
  readonly children: { allSuites(): Iterable<ReportedSuite> };
}

/** Reads only error names and static codes; messages from other errors may hold request data. */
function failureCode(errors: ReadonlyArray<ReportedError> | undefined): FailureCode | undefined {
  for (const error of errors ?? []) {
    if (error.name === E2E_FAILURE_NAME && isFailureCode(error.message)) return error.message;
  }
  return undefined;
}

function writeStdout(line: string): void {
  process.stdout.write(`${line}\n`);
}

/** Prints one PASS or FAIL line per scenario and nothing else: no diffs, bodies, URLs, or stacks. */
export class SafeReporter {
  constructor(private readonly write: (line: string) => void = writeStdout) {}

  onTestCaseResult(testCase: ReportedTestCase): void {
    const name = isScenario(testCase.name) ? testCase.name : UNNAMED;
    const { state, errors } = testCase.result();
    if (state === TestState.Passed) {
      this.write(`PASS ${name}`);
    } else if (state === TestState.Failed) {
      const code = failureCode(errors);
      this.write(code ? `FAIL ${name}: ${code}` : `FAIL ${name}`);
    } else {
      this.write(`FAIL ${name}: ${FailureCode.NotRun}`);
    }
  }

  onTestModuleEnd(testModule: ReportedModule): void {
    const errors = [...testModule.errors()];
    for (const suite of testModule.children.allSuites()) errors.push(...suite.errors());
    if (errors.length === 0) return;
    this.write(`FAIL ${SETUP}: ${failureCode(errors) ?? FailureCode.SetupFailed}`);
  }

  onTestRunEnd(
    testModules: ReadonlyArray<unknown>,
    unhandledErrors: ReadonlyArray<ReportedError>,
  ): void {
    if (testModules.length === 0 || unhandledErrors.length > 0) {
      this.write(`FAIL ${SETUP}: ${FailureCode.SetupFailed}`);
    }
  }
}
