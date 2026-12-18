import { StyleSheet } from 'react-native';

function parseColor(value: string): [number, number, number, number] | null {
  const hex8 = /^#([0-9a-f]{8})$/i.exec(value.trim());
  if (hex8?.[1]) {
    const channels = Number.parseInt(hex8[1], 16);
    return [
      (channels >> 24) & 255,
      (channels >> 16) & 255,
      (channels >> 8) & 255,
      (channels & 255) / 255,
    ];
  }
  const hex6 = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (hex6?.[1]) {
    const channels = Number.parseInt(hex6[1], 16);
    return [(channels >> 16) & 255, (channels >> 8) & 255, channels & 255, 1];
  }
  const rgba = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)$/.exec(value.trim());
  if (rgba?.[1] && rgba[2] && rgba[3] && rgba[4]) {
    return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), Number(rgba[4])];
  }
  return null;
}

function canonicalColor(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  const channels = parseColor(value);
  if (!channels) {
    return value;
  }
  const alpha = Math.round(channels[3] * 1000) / 1000;
  return `rgba(${channels[0]}, ${channels[1]}, ${channels[2]}, ${alpha})`;
}

function canonicalStyle(style: unknown): Record<string, unknown> {
  const flat = StyleSheet.flatten(style as Parameters<typeof StyleSheet.flatten>[0]) ?? {};
  return Object.fromEntries(
    Object.entries(flat).map(([key, value]) => [key, canonicalColor(value)]),
  );
}

interface StyleMatcherThis {
  equals: (left: unknown, right: unknown) => boolean;
  isNot: boolean;
  utils: {
    matcherHint: (name: string, received: string, expected: string) => string;
    diff: (expected: unknown, received: unknown) => string | null;
  };
}

// Testing Library installs toHaveStyle when a test file imports it, after this file runs.
// Replace the export first so that install picks up color-normalized comparison.
const matchers = require('@testing-library/react-native/dist/matchers/to-have-style') as {
  toHaveStyle: (instance: { props: { style?: unknown } }, style: object) => unknown;
};
matchers.toHaveStyle = function (this: StyleMatcherThis, instance, style) {
  const utils = require('@testing-library/react-native/dist/matchers/utils') as {
    checkHostElement: (instance: unknown, matcher: unknown, context: unknown) => void;
  };
  utils.checkHostElement(instance, matchers.toHaveStyle, this);
  const expected = canonicalStyle(style);
  const received = canonicalStyle(instance.props.style);
  const pass = Object.keys(expected).every((key) => this.equals(expected[key], received[key]));
  return {
    pass,
    message: () => {
      const hint = this.utils.matcherHint(
        `${this.isNot ? '.not' : ''}.toHaveStyle`,
        'instance',
        '',
      );
      return `${hint}\n\n${this.utils.diff(expected, received) ?? ''}`;
    },
  };
};
