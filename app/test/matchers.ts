import { StyleSheet } from 'react-native';

function canonicalColor(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  const hex = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (hex?.[1]) {
    const channels = Number.parseInt(hex[1], 16);
    return `rgba(${(channels >> 16) & 255}, ${(channels >> 8) & 255}, ${channels & 255}, 1)`;
  }
  const rgba = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)$/.exec(value.trim());
  if (rgba) {
    return `rgba(${rgba[1]}, ${rgba[2]}, ${rgba[3]}, ${rgba[4]})`;
  }
  return value;
}

expect.extend({
  toHaveStyle(instance: { props: { style?: unknown } }, style: object) {
    const expected = StyleSheet.flatten(style) ?? {};
    const received = StyleSheet.flatten(instance.props.style) ?? {};
    const pass = Object.keys(expected).every((key) =>
      this.equals(
        canonicalColor(expected[key as keyof typeof expected]),
        canonicalColor(received[key as keyof typeof received]),
      ),
    );
    return {
      pass,
      message: () => {
        const hint = this.utils.matcherHint(`${this.isNot ? '.not' : ''}.toHaveStyle`, 'instance', '');
        return `${hint}\n\n${this.utils.diff(expected, received) ?? ''}`;
      },
    };
  },
});
