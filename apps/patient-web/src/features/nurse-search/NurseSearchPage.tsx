import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button } from '../../components';
import { PatientLayout } from '../../components/layout/PatientLayout';
import { getErrorMessage } from '../../lib/errors';
import { useAuth } from '../auth';
import { searchNurses, toTimeWindow } from './nurse-search.api';
import type { CareLocation } from './nurse-search.api';
import { getPatientProfiles } from '../patient-profiles/patient-profiles.api';
import type { PatientProfileDto } from '../patient-profiles/patient-profiles.types';
import { Link } from 'react-router-dom';
import { EMPTY_FILTERS } from './nurse-search.types';
import { findService, useServiceCatalog } from '../service-catalog/service-catalog';
import type { NurseSearchFilters, NurseSummary } from './nurse-search.types';
import { NurseCard } from './components/NurseCard';
import { NurseFilters } from './components/NurseFilters';

type Status = 'idle' | 'loading' | 'ready' | 'error';

const hasLocation = (p: PatientProfileDto) => p.lat != null && p.lng != null;

/**
 * Tìm điều dưỡng (FR-SEARCH-01) — dịch vụ · địa chỉ chăm sóc · khung giờ · Tier · giới tính.
 * Backend (docs/api/nurse-search.api.md) bắt buộc dịch vụ + khung giờ + toạ độ chăm sóc; chỉ trả điều dưỡng
 * ACTIVE, đủ ký quỹ, đúng Tier cho dịch vụ, còn lịch trống và trong bán kính. Chưa đủ thì chưa gọi API.
 */
export function NurseSearchPage() {
  const { user, signOut } = useAuth();
  const catalog = useServiceCatalog();
  const [filters, setFilters] = useState<NurseSearchFilters>(EMPTY_FILTERS);
  const [items, setItems] = useState<NurseSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState<Status>('idle');
  const [page, setPage] = useState(1);
  const [profiles, setProfiles] = useState<PatientProfileDto[]>([]);
  const [profilesError, setProfilesError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const requestId = useRef(0); // bỏ kết quả của lượt gọi cũ khi bộ lọc đổi nhanh

  /* Hồ sơ người được chăm sóc → toạ độ địa chỉ chăm sóc; chọn sẵn hồ sơ đầu tiên có vị trí */
  useEffect(() => {
    let cancelled = false;
    getPatientProfiles().then((res) => {
      if (cancelled) return;
      if (!res.success) {
        setProfilesError(getErrorMessage(res.error, 'Chưa tải được hồ sơ người được chăm sóc.'));
        return;
      }
      setProfiles(res.data);
      const first = res.data.find(hasLocation);
      if (first) setFilters((f) => (f.profileId ? f : { ...f, profileId: first.id }));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const profile = profiles.find((p) => p.id === filters.profileId);
  const location: CareLocation | null = profile && hasLocation(profile) ? { lat: profile.lat!, lng: profile.lng! } : null;
  const window = toTimeWindow(filters);
  const startsInFuture = !!window && Date.parse(window.startAt) > Date.now();

  /** Những gì còn thiếu để backend tìm được (dịch vụ, nơi chăm sóc, khung giờ ở tương lai). */
  const missing: string[] = [];
  if (!filters.service) missing.push('dịch vụ');
  if (!location) missing.push('người được chăm sóc (có vị trí địa chỉ)');
  if (!window) missing.push('ngày, giờ bắt đầu và độ dài ca');
  else if (!startsInFuture) missing.push('giờ bắt đầu ở tương lai');
  const ready = missing.length === 0;
  const key = ready ? JSON.stringify({ filters, location }) : '';

  const run = useCallback(async (f: NurseSearchFilters, loc: CareLocation) => {
    const id = ++requestId.current;
    setStatus('loading');
    setError(null);
    const res = await searchNurses(f, loc, 1);
    if (id !== requestId.current) return;
    if (!res.success) {
      setStatus('error');
      setError(getErrorMessage(res.error, 'Chưa tải được danh sách điều dưỡng. Vui lòng thử lại.'));
      return;
    }
    setItems(res.data.items);
    setTotal(res.data.total);
    setPage(1);
    setStatus('ready');
  }, []);

  useEffect(() => {
    if (!key) {
      requestId.current++;
      setItems([]);
      setTotal(0);
      setError(null);
      setStatus('idle');
      return;
    }
    const { filters: f, location: loc } = JSON.parse(key) as { filters: NurseSearchFilters; location: CareLocation };
    run(f, loc);
  }, [key, run]);

  const loadMore = async () => {
    if (!location) return;
    setLoadingMore(true);
    const res = await searchNurses(filters, location, page + 1);
    setLoadingMore(false);
    if (!res.success) {
      setError(getErrorMessage(res.error));
      return;
    }
    setItems((prev) => [...prev, ...res.data.items]);
    setTotal(res.data.total);
    setPage(res.data.page);
  };

  const invasiveSelected = findService(catalog.services, filters.service)?.group === 'INVASIVE';

  /** Mời trực tiếp: mang theo dịch vụ/khung giờ đang lọc sang luồng đặt ca để khách khỏi nhập lại. */
  const inviteHref = (n: NurseSummary) => {
    const q = new URLSearchParams({ nurseId: n.nurseId, nurseName: n.fullName });
    if (filters.service) q.set('service', filters.service);
    if (filters.profileId) q.set('profileId', filters.profileId);
    if (toTimeWindow(filters)) {
      q.set('date', filters.date);
      q.set('startTime', filters.startTime);
      if (filters.durationHours) q.set('duration', String(filters.durationHours));
    }
    return `/bookings/new?${q.toString()}`;
  };

  return (
    <PatientLayout fullName={user?.full_name} phone={user?.phone} onSignOut={signOut}>
      <div className="page-head page-head--row">
        <div>
          <h1>Tìm điều dưỡng</h1>
          <p>Chỉ hiển thị điều dưỡng đã được thẩm định, còn lịch trống và đủ chuyên môn cho dịch vụ bạn chọn.</p>
        </div>
        <Link to="/bookings/new" className="btn btn-secondary">Đặt ca không chọn điều dưỡng</Link>
      </div>

      <div className="ns-layout">
        <NurseFilters value={filters} onChange={setFilters} profiles={profiles} />

        <section aria-live="polite" aria-busy={status === 'loading'}>
          {profilesError && <Alert title={profilesError} />}

          {status === 'idle' && (
            <div className="card step-card">
              <b className="text-navy">Chọn {missing.join(', ')} để tìm điều dưỡng</b>
              <p className="step-card__sub" style={{ marginTop: 6 }}>
                Hệ thống chỉ hiện điều dưỡng còn lịch trống đúng khung giờ, đủ chuyên môn cho dịch vụ và ở gần địa chỉ chăm sóc.
              </p>
              {profiles.length > 0 && !profiles.some(hasLocation) && (
                <p className="step-card__sub">
                  Hồ sơ của bạn chưa có vị trí địa chỉ. <Link to="/patient-profiles">Cập nhật hồ sơ người được chăm sóc</Link>.
                </p>
              )}
              {profiles.length === 0 && !profilesError && (
                <p className="step-card__sub">
                  Bạn chưa có hồ sơ người được chăm sóc. <Link to="/patient-profiles">Tạo hồ sơ</Link>.
                </p>
              )}
            </div>
          )}

          {error && location && (
            <Alert title={error}>
              <Button type="button" variant="secondary" size="sm" onClick={() => run(filters, location)}>Thử lại</Button>
            </Alert>
          )}

          {status === 'loading' && items.length === 0 && <div className="card step-card skeleton">Đang tìm điều dưỡng phù hợp…</div>}

          {status === 'ready' && items.length === 0 && (
            <div className="card step-card text-center">
              <b className="text-navy">Chưa có điều dưỡng phù hợp</b>
              <p className="step-card__sub" style={{ marginTop: 6 }}>
                Thử đổi khung giờ hoặc bỏ bớt bộ lọc cấp độ / giới tính.
              </p>
              <Button type="button" variant="secondary" onClick={() => setFilters({ ...filters, tier: '', gender: '' })}>Bỏ lọc cấp độ & giới tính</Button>
            </div>
          )}

          {items.length > 0 && (
            <>
              <p className="ns-count">
                {status === 'loading' ? 'Đang cập nhật…' : `${total} điều dưỡng phù hợp`}
              </p>
              <div className="ns-grid" style={{ opacity: status === 'loading' ? 0.55 : 1 }}>
                {items.map((n) => (
                  <NurseCard
                    key={n.nurseId}
                    nurse={n}
                    inviteHref={inviteHref(n)}
                    inviteBlockedReason={
                      invasiveSelected && n.tier === 'TIER_1_BASIC' ? 'Cấp 1 không thực hiện thủ thuật y tế' : null
                    }
                  />
                ))}
              </div>
              {items.length < total && (
                <div className="step-card__actions" style={{ justifyContent: 'center' }}>
                  <Button type="button" variant="secondary" onClick={loadMore} loading={loadingMore}>Xem thêm</Button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </PatientLayout>
  );
}
