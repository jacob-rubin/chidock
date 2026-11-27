/**
 * @jest-environment node
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  ApiErrorCode,
  LegKind,
  SelectionWarning,
  StationMode,
  TripOutcome,
} from '../../src/api/types';

interface EnumSchema {
  enum: string[];
}

const doc = JSON.parse(
  readFileSync(path.resolve(__dirname, '../../../../docs/api/openapi.json'), 'utf8'),
);
const schemas = doc.components.schemas;

function wireValues(schema: EnumSchema): string[] {
  return [...schema.enum].sort();
}

function enumValues(values: Record<string, string>): string[] {
  return Object.values(values).sort();
}

function queryParam(route: string, name: string): EnumSchema {
  const params: { name: string; schema: EnumSchema }[] = doc.paths[route].get.parameters;
  const param = params.find((p) => p.name === name);
  if (!param) {
    throw new Error(`${route} has no ${name} parameter`);
  }
  return param.schema;
}

test.each([
  ['TripOutcome', TripOutcome, schemas.Trip.properties.outcome],
  ['SelectionWarning', SelectionWarning, schemas.Trip.properties.warnings.items],
  ['LegKind', LegKind, schemas.TripLeg.properties.kind],
  ['StationMode', StationMode, queryParam('/v1/stations/nearby', 'mode')],
  ['ApiErrorCode', ApiErrorCode, schemas.ErrorResponse.properties.error.properties.code],
])('%s values equal the OpenAPI enum', (_name, values, schema) => {
  expect(enumValues(values)).toEqual(wireValues(schema));
});
