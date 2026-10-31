import { ApiError, ErrorCode } from '../errors.js';
import { MapsUpstreamError } from './types.js';

/** Clients get a fixed message; the upstream detail stays in the maps_request log. */
export async function translateMapsErrors<T>(call: Promise<T>): Promise<T> {
  try {
    return await call;
  } catch (error) {
    if (error instanceof MapsUpstreamError) {
      throw new ApiError(502, ErrorCode.MapsUpstreamError, 'Maps service is unavailable');
    }
    throw error;
  }
}
