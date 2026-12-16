import { router } from 'expo-router';

/**
 * Opens results from the search or plan modal. Popping back to the (map) group closes the modal;
 * navigate would push a second (map) route, and a second map, above it.
 */
export function openResults() {
  router.dismissTo('/results');
}
