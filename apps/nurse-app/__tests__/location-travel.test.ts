import Geolocation from 'react-native-geolocation-service';
import * as Permissions from 'react-native-permissions';
import {
  __resetLocationStateForTest,
  getLastLocationError,
  getLastPosition,
  requestLocationNow,
  startLiveLocation,
  stopLiveLocation,
  subscribeLiveLocation,
  subscribeLocationError,
} from '../src/lib/location';
import {
  __resetMockTravelStateForTest,
  getTravelState,
  startTravel,
} from '../src/features/shifts/travel.api';
import { setAuthToken } from '../src/lib/api-client';

describe('location sync & travel API', () => {
  const originalUseMockShifts = process.env.USE_MOCK_SHIFTS;

  beforeEach(() => {
    __resetLocationStateForTest();
    __resetMockTravelStateForTest();
    setAuthToken('test-nurse-jwt');
    jest.clearAllMocks();
    (Permissions.check as jest.Mock).mockResolvedValue('granted');
    (Permissions.request as jest.Mock).mockResolvedValue('granted');
  });

  afterEach(() => {
    stopLiveLocation();
    process.env.USE_MOCK_SHIFTS = originalUseMockShifts;
  });

  it('requestLocationNow updates lastPosition, notifies subscribers, and sends PUT /nurse/location', async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, data: { updated: true } }),
    });
    (globalThis as { fetch: unknown }).fetch = mockFetch;

    (Geolocation.getCurrentPosition as jest.Mock).mockImplementation((success) => {
      success({ coords: { latitude: 16.0603, longitude: 108.2146 } });
    });

    const received: Array<{ lat: number; lng: number }> = [];
    const unsub = subscribeLiveLocation((pos) => received.push({ lat: pos.lat, lng: pos.lng }));

    const pos = await requestLocationNow();
    unsub();

    expect(pos).not.toBeNull();
    expect(pos?.lat).toBe(16.0603);
    expect(pos?.lng).toBe(108.2146);
    expect(getLastPosition()?.lat).toBe(16.0603);
    expect(received).toEqual([{ lat: 16.0603, lng: 108.2146 }]);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toContain('/nurse/location');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ lat: 16.0603, lng: 108.2146 });
  });

  it('tracks denied permission error when location permission is rejected', async () => {
    (Permissions.check as jest.Mock).mockResolvedValue('denied');
    (Permissions.request as jest.Mock).mockResolvedValue('denied');

    const errors: Array<string | null> = [];
    const unsub = subscribeLocationError((err) => errors.push(err));

    const pos = await requestLocationNow();
    unsub();

    expect(pos).toBeNull();
    expect(getLastLocationError()).toBe('denied');
    expect(errors).toContain('denied');
  });

  it('startLiveLocation watches GPS, sends to server, and cleans up on stopLiveLocation', async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, data: { updated: true } }),
    });
    (globalThis as { fetch: unknown }).fetch = mockFetch;

    let watchCallback: ((pos: { coords: { latitude: number; longitude: number } }) => void) | null =
      null;
    (Geolocation.watchPosition as jest.Mock).mockImplementation((success) => {
      watchCallback = success;
      return 42;
    });

    const stop = startLiveLocation();
    // Wait for ensureLocationPermission async chain
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(Geolocation.watchPosition).toHaveBeenCalledTimes(1);
    watchCallback?.({ coords: { latitude: 16.0718, longitude: 108.2205 } });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(getLastPosition()?.lat).toBe(16.0718);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    stop();
    expect(Geolocation.clearWatch).toHaveBeenCalledWith(42);
  });

  it('travel.api works in mock mode and preserves initial travelStartedAt', async () => {
    process.env.USE_MOCK_SHIFTS = 'true';

    const before = await getTravelState('bk-101');
    expect(before).toEqual({
      success: true,
      data: { travelStartedAt: null, onTheWay: false },
    });

    const started = await startTravel('bk-101');
    expect(started.success).toBe(true);
    if (started.success) {
      expect(started.data.onTheWay).toBe(true);
      expect(started.data.travelStartedAt).toBeTruthy();

      const after = await getTravelState('bk-101');
      expect(after).toEqual({
        success: true,
        data: { travelStartedAt: started.data.travelStartedAt, onTheWay: true },
      });
    }
  });

  it('travel.api hits GET /bookings/:id/nurse-location and POST /bookings/:id/start-travel in real mode', async () => {
    process.env.USE_MOCK_SHIFTS = 'false';

    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: { travelStartedAt: null, onTheWay: false },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: { travelStartedAt: '2026-12-08T08:00:00.000Z', onTheWay: true },
        }),
      });
    (globalThis as { fetch: unknown }).fetch = mockFetch;

    const stateRes = await getTravelState('bk-202');
    expect(stateRes).toEqual({
      success: true,
      data: { travelStartedAt: null, onTheWay: false },
    });
    expect(mockFetch.mock.calls[0][0]).toContain('/bookings/bk-202/nurse-location');

    const startRes = await startTravel('bk-202');
    expect(startRes).toEqual({
      success: true,
      data: { travelStartedAt: '2026-12-08T08:00:00.000Z', onTheWay: true },
    });
    expect(mockFetch.mock.calls[1][0]).toContain('/bookings/bk-202/start-travel');
    expect(mockFetch.mock.calls[1][1].method).toBe('POST');
  });
});
