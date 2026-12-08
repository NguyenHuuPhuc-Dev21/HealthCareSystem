import { apiClient, ApiResponse } from '../../lib/api-client';
import { enqueueAction, isNetworkConnected } from '../active-shift/offline-queue';

export interface SosTriggerPayload {
  bookingId: string;
  latitude: number;
  longitude: number;
  currentVitals?: Record<string, unknown>;
}

export interface SosResponseData {
  triggered: boolean;
  emergency_id: string;
}

export interface SosResult extends ApiResponse<SosResponseData> {
  isOfflineQueued?: boolean;
}

export async function triggerSos(payload: SosTriggerPayload): Promise<SosResult> {
  const online = await isNetworkConnected();

  if (!online) {
    await enqueueAction({
      bookingId: payload.bookingId,
      type: 'TRIGGER_SOS',
      payload,
    });
    return {
      success: true,
      isOfflineQueued: true,
      data: { triggered: true, emergency_id: `offline_emergency_${Date.now()}` },
    };
  }

  try {
    const res = await apiClient<SosResponseData>(
      `/bookings/${payload.bookingId}/sos`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );

    if (!res.success && (!res.error?.code || res.error?.code === 'NETWORK_ERROR')) {
      await enqueueAction({
        bookingId: payload.bookingId,
        type: 'TRIGGER_SOS',
        payload,
      });
      return {
        success: true,
        isOfflineQueued: true,
        data: { triggered: true, emergency_id: `offline_emergency_${Date.now()}` },
      };
    }

    return res;
  } catch {
    await enqueueAction({
      bookingId: payload.bookingId,
      type: 'TRIGGER_SOS',
      payload,
    });
    return {
      success: true,
      isOfflineQueued: true,
      data: { triggered: true, emergency_id: `offline_emergency_${Date.now()}` },
    };
  }
}


export interface SosIncidentReportPayload {
  note: string;
  called115?: boolean;
  hospital?: string | null;
}

/**
 * POST /api/v1/sos-alerts/:id/report — nộp báo cáo diễn biến sự cố sau khi bấm SOS.
 */
export async function submitSosIncidentReport(
  sosAlertId: string,
  payload: SosIncidentReportPayload,
): Promise<ApiResponse<unknown>> {
  return apiClient<unknown>(`/sos-alerts/${encodeURIComponent(sosAlertId)}/report`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      note: payload.note.trim(),
      called115: payload.called115 ?? true,
      hospital: payload.hospital?.trim() ? payload.hospital.trim() : null,
    }),
  });
}
