import { router, Slot, Stack } from 'expo-router';
import { act, renderRouter, screen, type RenderRouterResult } from 'expo-router/testing-library';
import { Text } from 'react-native';
import { openResults } from '../../src/journey/openResults';

// The same shape as app/: one (map) group drawing its screens in a Slot, with full-screen modals above it.
function RootLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(map)" />
      <Stack.Screen name="search" options={{ presentation: 'fullScreenModal' }} />
      <Stack.Screen name="plan" options={{ presentation: 'fullScreenModal' }} />
    </Stack>
  );
}

const routes = {
  _layout: RootLayout,
  '(map)/_layout': () => <Slot />,
  '(map)/index': () => <Text>Home</Text>,
  '(map)/results': () => <Text>Results</Text>,
  search: () => <Text>Search</Text>,
  plan: () => <Text>Plan</Text>,
};

interface RouteTree {
  routes?: { name: string; state?: RouteTree }[];
}

/** The root stack as nested route names, for example ['(map)', ['index']]. */
function rootStack(rendered: RenderRouterResult) {
  const names = (tree: RouteTree | undefined): unknown[] =>
    (tree?.routes ?? []).map((route) =>
      route.state ? [route.name, names(route.state)] : route.name,
    );
  const root = rendered.getRouterState() as RouteTree | undefined;
  return names(root?.routes?.[0]?.state);
}

describe.each(['/search', '/plan'] as const)('openResults from %s', (modal) => {
  let rendered: RenderRouterResult;

  beforeEach(async () => {
    rendered = await renderRouter(routes, { initialUrl: '/' });
    await act(async () => router.push(modal));
    await act(async () => openResults());
  });

  test('closes the modal and shows results in the one map group', () => {
    expect(screen).toHavePathname('/results');
    expect(rootStack(rendered)).toEqual([['(map)', ['index', 'results']]]);
  });

  test('Back returns to home', async () => {
    await act(async () => router.back());
    expect(screen).toHavePathname('/');
    expect(rootStack(rendered)).toEqual([['(map)', ['index']]]);
  });
});
