import React, { useEffect, useState } from 'react';
import { MapPinOff, RefreshCw } from 'lucide-react';
import { getLastPosition, subscribeLiveLocation } from '../lib/location';

type Problem = 'denied' | 'unavailable' | 'unsupported' | null;

/**
 * Nhắc điều dưỡng bật định vị. Vị trí do lib/location.ts gửi lên (PUT /nurse/location) khi app mở;
 * nếu trình duyệt bị chặn quyền vị trí hoặc máy tắt GPS thì lib im lặng bỏ qua → điều dưỡng không nhận được
 * ca gấp qua Radar và không hiện khi khách tìm. Banner này chỉ báo lỗi, không tự gửi vị trí.
 */
export const LocationBanner: React.FC = () => {
  const [problem, setProblem] = useState<Problem>(null);
  const [checkKey, setCheckKey] = useState(0);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setProblem('unsupported');
      return;
    }
    let alive = true;
    // Có vị trí mới từ lib/location.ts → hết lỗi
    const unsubscribe = subscribeLiveLocation(() => {
      if (alive) setProblem(null);
    });

    // Quyền vị trí (Chrome/Edge/Firefox hỗ trợ Permissions API); đổi quyền trong cài đặt → cập nhật ngay
    let status: PermissionStatus | null = null;
    const onChange = () => {
      if (!alive || !status) return;
      if (status.state === 'denied') setProblem('denied');
      else setCheckKey((k) => k + 1); // vừa cho phép → thử lấy vị trí lại
    };
    navigator.permissions
      ?.query({ name: 'geolocation' as PermissionName })
      .then((s) => {
        status = s;
        if (!alive) return;
        if (s.state === 'denied') setProblem('denied');
        s.addEventListener('change', onChange);
      })
      .catch(() => undefined);

    // Thử lấy vị trí một lần: quyền đã cho nhưng máy tắt GPS / quá thời gian → báo "chưa lấy được vị trí"
    navigator.geolocation.getCurrentPosition(
      () => {
        if (alive) setProblem(null);
      },
      (err) => {
        if (!alive) return;
        if (err.code === err.PERMISSION_DENIED) setProblem('denied');
        else if (!getLastPosition()) setProblem('unavailable');
      },
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 5 * 60_000 },
    );

    return () => {
      alive = false;
      unsubscribe();
      status?.removeEventListener('change', onChange);
    };
  }, [checkKey]);

  if (!problem) return null;

  const message =
    problem === 'denied'
      ? 'Bạn đã chặn quyền vị trí. Bấm biểu tượng ổ khoá cạnh thanh địa chỉ → Vị trí → Cho phép, rồi bấm "Thử lại".'
      : problem === 'unsupported'
        ? 'Trình duyệt này không hỗ trợ định vị. Hãy dùng Chrome, Edge hoặc Safari bản mới.'
        : 'Chưa lấy được vị trí — kiểm tra đã bật định vị (GPS / Location) trên máy chưa.';

  return (
    <div
      role="alert"
      style={{
        background: 'var(--accent-ochre-soft)',
        color: 'var(--accent-ochre-dark)',
        padding: '10px 20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexWrap: 'wrap',
        gap: 12,
        fontSize: 'var(--text-body)',
        fontWeight: 600,
        borderBottom: '1px solid var(--accent-ochre-border)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <MapPinOff size={20} aria-hidden="true" />
        <span>
          Hệ thống chưa có vị trí của bạn — Bảng việc chỉ hiện ca trong bán kính 10 km quanh bạn, nên bạn sẽ không thấy ca nào, không nhận được ca gấp và không hiện khi khách tìm điều dưỡng.{' '}
          {message}
        </span>
      </div>
      {problem !== 'unsupported' && (
        <button
          type="button"
          onClick={() => setCheckKey((k) => k + 1)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            background: 'var(--accent-ochre-dark)',
            color: '#fff',
            border: 0,
            borderRadius: 8,
            padding: '6px 12px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <RefreshCw size={16} aria-hidden="true" /> Thử lại
        </button>
      )}
    </div>
  );
};
