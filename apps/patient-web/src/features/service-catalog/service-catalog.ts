/**
 * Danh mục dịch vụ đặt được — GET /api/v1/services (public, backend admin-catalog · docs/api/admin-catalog.api.md).
 * Mã dịch vụ ở đây chính là `serviceCode` mà POST /bookings/quote, POST /bookings và GET /nurses/search nhận.
 *
 * Tải một lần cho cả app (cache trong bộ nhớ). Lỗi mạng → dùng danh mục dự phòng SERVICE_CATEGORIES
 * (đúng seed) và báo `stale` để màn hình hiện cảnh báo nhẹ, không chặn khách.
 */
import { useEffect, useState } from 'react';
import { apiClient } from '../../lib/api-client';
import { SERVICE_CATEGORIES } from '../nurse-search/nurse-search.types';
import type { NurseTier, ServiceCategory, ServiceUnit } from '../nurse-search/nurse-search.types';

/** Một dòng GET /services (camelCase, như backend trả). */
export interface PublicServiceDto {
  code: string;
  name: string;
  serviceType: 'TASK_BASED' | 'SHIFT_BASED' | 'CONTRACT';
  isInvasive: boolean;
  requiredTier: NurseTier;
  basePrice: number;
  unit: ServiceUnit;
  shiftHours: number | null;
}

export function toServiceCategory(d: PublicServiceDto): ServiceCategory {
  return {
    code: d.code,
    label: d.name,
    group: d.isInvasive ? 'INVASIVE' : 'NON_INVASIVE',
    unit: d.unit,
    requiredTier: d.requiredTier,
    basePrice: Number(d.basePrice),
    shiftHours: d.shiftHours ?? null,
  };
}

export interface ServiceCatalogState {
  services: ServiceCategory[];
  /** true khi chưa có kết quả lần đầu. */
  loading: boolean;
  /** true khi đang dùng danh mục dự phòng vì không tải được từ máy chủ. */
  stale: boolean;
}

let cache: ServiceCategory[] | null = null;
let inflight: Promise<ServiceCatalogState> | null = null;

export async function loadServiceCatalog(): Promise<ServiceCatalogState> {
  if (cache) return { services: cache, loading: false, stale: false };
  if (!inflight) {
    inflight = apiClient<{ items: PublicServiceDto[] }>('/services').then((res) => {
      inflight = null;
      if (res.success && Array.isArray(res.data?.items)) {
        cache = res.data.items.map(toServiceCategory);
        return { services: cache, loading: false, stale: false };
      }
      return { services: SERVICE_CATEGORIES, loading: false, stale: true };
    });
  }
  return inflight;
}

/** Hook dùng ở màn đặt ca và tìm điều dưỡng. */
export function useServiceCatalog(): ServiceCatalogState {
  const [state, setState] = useState<ServiceCatalogState>(() =>
    cache ? { services: cache, loading: false, stale: false } : { services: [], loading: true, stale: false },
  );
  useEffect(() => {
    if (cache) return;
    let cancelled = false;
    loadServiceCatalog().then((s) => {
      if (!cancelled) setState(s);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}

export function findService(services: ServiceCategory[], code: string | null | undefined): ServiceCategory | undefined {
  return code ? services.find((s) => s.code === code) : undefined;
}
