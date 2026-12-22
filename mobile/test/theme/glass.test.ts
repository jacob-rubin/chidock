import { glass } from '@/theme/glass';

it('uses only boxShadow for the marker shadow', () => {
  expect(glass.buttonShadow).toEqual({ boxShadow: expect.any(String) });
});
