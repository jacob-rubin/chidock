import { glass } from '@/theme/glass';

it.each([
  ['surface', glass.shadow],
  ['button', glass.buttonShadow],
])('uses only boxShadow for the glass %s shadow', (_name, style) => {
  expect(style).toEqual({ boxShadow: expect.any(String) });
});
