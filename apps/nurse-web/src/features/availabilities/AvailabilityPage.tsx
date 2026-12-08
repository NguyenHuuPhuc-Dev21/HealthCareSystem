import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Activity,
    ArrowLeft,
    Calendar as CalendarIcon,
    CheckCircle2,
    Clock,
    Lock,
    Tag,
    X,
} from 'lucide-react';
import { getAvailabilities, updateAvailabilities } from './availabilities.api';
import { TimeInput24 } from '../../components/TimeInput24';
import { DEFAULT_TRAVEL_BUFFER_MINUTES } from '@healthcare-system/shared';
import type {
    ConfirmedBooking,
    RecurringWindow,
} from './availability.types';
import {
    WEEKDAY_ORDER,
    findOverlap,
    formatWindow,
    isOvernight,
    lockedWindows,
    minutesOf,
    newId,
} from './availability.types';

/**
 * N13 · Lịch rảnh hằng tuần.
 * - Cột trái: Khung giờ rảnh hằng tuần (thêm/xóa khung giờ, gợi ý ca nhanh, khóa ca đã chốt).
 * - Cột phải: Thẻ Lưu lịch rảnh & danh sách Ca đã chốt sắp tới.
 */

const ALL_DAY = { startTime: '00:00', endTime: '23:59' };

export const AvailabilityPage: React.FC = () => {
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [initial, setInitial] = useState<string>('');
    const [recurring, setRecurring] = useState<RecurringWindow[]>([]);
    const [bookings, setBookings] = useState<ConfirmedBooking[]>([]);

    const [openAddDay, setOpenAddDay] = useState<number | null>(null);
    const [addStart, setAddStart] = useState('07:00');
    const [addEnd, setAddEnd] = useState('12:00');
    const [dayError, setDayError] = useState<Record<number, string>>({});

    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [saveOk, setSaveOk] = useState(false);

    const applyData = (d: {
        recurring: RecurringWindow[];
        bookings: ConfirmedBooking[];
    }) => {
        setRecurring(d.recurring);
        setBookings(d.bookings);
        setInitial(JSON.stringify({ recurring: d.recurring }));
    };

    useEffect(() => {
        (async () => {
            const res = await getAvailabilities();
            if (res.success) applyData(res.data);
            else setLoadError(res.error?.message ?? 'Không tải được lịch rảnh.');
            setLoading(false);
        })();
    }, []);

    const dirty =
        initial !== '' &&
        JSON.stringify({ recurring }) !== initial;

    const locked = useMemo(() => lockedWindows(recurring, bookings), [recurring, bookings]);

    const clearSaveState = () => {
        setSaveOk(false);
        setSaveError(null);
    };

    // ---------- Khung tuần ----------
    const handleAddWindow = (dayOfWeek: number) => {
        clearSaveState();
        if (!addStart || !addEnd) {
            setDayError({ [dayOfWeek]: 'Hãy chọn giờ bắt đầu và giờ kết thúc.' });
            return;
        }
        if (addStart === addEnd) {
            setDayError({ [dayOfWeek]: 'Giờ bắt đầu và kết thúc không được trùng nhau.' });
            return;
        }
        const overlap = findOverlap(recurring, dayOfWeek, { startTime: addStart, endTime: addEnd });
        if (overlap) {
            setDayError({
                [dayOfWeek]: `Khung giờ bị trùng với khung đã có (${formatWindow(overlap)}). Hệ thống tự chặn ca trùng giờ — hãy chọn khung khác.`,
            });
            return;
        }
        setRecurring((prev) => [
            ...prev,
            { id: newId('w'), dayOfWeek, startTime: addStart, endTime: addEnd },
        ]);
        setDayError({});
        setOpenAddDay(null);
    };

    const handleRemoveWindow = (w: RecurringWindow) => {
        clearSaveState();
        if (locked.has(w.id)) return;
        setRecurring((prev) => prev.filter((x) => x.id !== w.id));
    };

    // ---------- Lưu ----------
    const handleSave = async () => {
        setSaving(true);
        setSaveError(null);
        setSaveOk(false);
        const res = await updateAvailabilities({ recurring, timeOff: [], dateAvailability: [] });
        setSaving(false);
        if (res.success) {
            applyData(res.data);
            setSaveOk(true);
        } else {
            setSaveError(res.error?.message ?? 'Lưu lịch rảnh thất bại, hãy thử lại.');
        }
    };

    if (loading) {
        return (
            <div className="card" style={{ textAlign: 'center', padding: '60px 20px' }}>
                <CalendarIcon size={36} style={{ color: 'var(--brand-jade)', marginBottom: '12px' }} />
                <h3 style={{ color: 'var(--ink-primary)' }}>Đang tải lịch rảnh…</h3>
            </div>
        );
    }

    return (
        <div>
            {/* Header trang (chuẩn NAV-0 / N-screens.html) */}
            <div className="page-head">
                <div>
                    <h1>Lịch rảnh</h1>
                    <p>Radar &amp; Job Board chỉ gợi ý việc trong khung giờ bạn đã mở</p>
                </div>
                <Link to="/" className="btn btn-secondary btn-sm" style={{ textDecoration: 'none' }}>
                    <ArrowLeft size={16} /> Về trang chủ
                </Link>
            </div>

            {loadError && (
                <div className="alert-error" style={{ marginBottom: 20 }}>
                    {loadError}
                </div>
            )}

            {/* Layout 1 cột gọn gàng */}
            <div className="ui-stack-lg" style={{ maxWidth: 840 }}>
                {/* Khung giờ rảnh hằng tuần + Nút Lưu */}
                <div className="card" style={{ padding: '24px 26px' }}>
                    <h3 style={{ color: 'var(--ink-primary)', fontSize: 'var(--text-title)', marginBottom: '8px' }}>
                        Khung giờ rảnh hằng tuần
                    </h3>

                    {WEEKDAY_ORDER.map(({ dayOfWeek, label }) => {
                        const windows = recurring
                            .filter((w) => w.dayOfWeek === dayOfWeek)
                            .sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime));

                        // Tìm mã ca khóa nếu có
                        const dayLockedCode = windows.find((w) => locked.has(w.id))
                            ? locked.get(windows.find((w) => locked.has(w.id))!.id)
                            : null;

                        return (
                            <React.Fragment key={dayOfWeek}>
                                <div className="week-row">
                                    <span className="dow">{label}</span>
                                    <div className="week-row__slots">
                                        {windows.length === 0 && (
                                            <span style={{ color: 'var(--ink-muted)', fontSize: 'var(--text-body)' }}>
                                                Chưa mở khung giờ rảnh
                                            </span>
                                        )}
                                        {windows.map((w) => {
                                            const lockCode = locked.get(w.id);
                                            const allDay =
                                                w.startTime === ALL_DAY.startTime && w.endTime === ALL_DAY.endTime;
                                            const night = isOvernight(w);

                                            return (
                                                <span
                                                    key={w.id}
                                                    className={`range-chip${night ? ' night' : ''}${
                                                        lockCode ? ' locked' : ''
                                                    }`}
                                                >
                                                    {lockCode && <Lock size={14} aria-hidden="true" />}
                                                    <span>
                                                        {allDay
                                                            ? 'Cả ngày'
                                                            : `${formatWindow(w)}${night ? ' · ca đêm' : ''}`}
                                                    </span>
                                                    {!lockCode ? (
                                                        <button
                                                            type="button"
                                                            className="chip-remove"
                                                            aria-label={`Xóa khung ${formatWindow(w)} ${label}`}
                                                            onClick={() => handleRemoveWindow(w)}
                                                        >
                                                            <X size={12} aria-hidden="true" />
                                                        </button>
                                                    ) : (
                                                        <span style={{ fontSize: 'var(--text-caption)', opacity: 0.85 }}>
                                                            · Đã có ca
                                                        </span>
                                                    )}
                                                </span>
                                            );
                                        })}
                                    </div>

                                    {dayLockedCode ? (
                                        <span className="chip grey week-row__right">
                                            Đơn {dayLockedCode}
                                        </span>
                                    ) : (
                                        <button
                                            type="button"
                                            className="btn btn-secondary btn-sm week-row__right"
                                            onClick={() => {
                                                setOpenAddDay(openAddDay === dayOfWeek ? null : dayOfWeek);
                                                setDayError({});
                                            }}
                                        >
                                            ＋ Thêm khung
                                        </button>
                                    )}
                                </div>

                                {/* Form thêm khung giờ dạng inline thu gọn */}
                                {openAddDay === dayOfWeek && (
                                    <div className="avail-add-inline">
                                        <div className="avail-add-inline__header">
                                            <strong>Thêm khung giờ cho {label}</strong>
                                            <button
                                                type="button"
                                                className="btn-close-sm"
                                                aria-label="Đóng form thêm khung giờ"
                                                onClick={() => {
                                                    setOpenAddDay(null);
                                                    setDayError({});
                                                }}
                                            >
                                                <X size={16} aria-hidden="true" />
                                            </button>
                                        </div>

                                        {/* Gợi ý khung giờ nhanh */}
                                        <div className="avail-presets">
                                            <span className="avail-presets__label">Gợi ý nhanh:</span>
                                            <button
                                                type="button"
                                                className="chip-preset"
                                                onClick={() => {
                                                    setAddStart('07:00');
                                                    setAddEnd('12:00');
                                                }}
                                            >
                                                Sáng (07:00 – 12:00)
                                            </button>
                                            <button
                                                type="button"
                                                className="chip-preset"
                                                onClick={() => {
                                                    setAddStart('13:00');
                                                    setAddEnd('18:00');
                                                }}
                                            >
                                                Chiều (13:00 – 18:00)
                                            </button>
                                            <button
                                                type="button"
                                                className="chip-preset night"
                                                onClick={() => {
                                                    setAddStart('19:00');
                                                    setAddEnd('06:00');
                                                }}
                                            >
                                                Đêm (19:00 – 06:00)
                                            </button>
                                            <button
                                                type="button"
                                                className="chip-preset"
                                                onClick={() => {
                                                    setAddStart(ALL_DAY.startTime);
                                                    setAddEnd(ALL_DAY.endTime);
                                                }}
                                            >
                                                Cả ngày
                                            </button>
                                        </div>

                                        <div className="avail-add-inline__inputs">
                                            <div className="field-group">
                                                <label>Từ giờ</label>
                                                <TimeInput24
                                                    ariaLabel="Từ giờ"
                                                    value={addStart}
                                                    onChange={setAddStart}
                                                    selectStyle={{ height: 44, padding: '0 10px', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 'var(--text-body-lg)', background: '#fff' }}
                                                />
                                            </div>
                                            <div className="field-group">
                                                <label>Đến giờ</label>
                                                <TimeInput24
                                                    ariaLabel="Đến giờ"
                                                    endOfDay
                                                    value={addEnd}
                                                    onChange={setAddEnd}
                                                    selectStyle={{ height: 44, padding: '0 10px', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 'var(--text-body-lg)', background: '#fff' }}
                                                />
                                            </div>
                                            <div className="avail-add-inline__actions">
                                                <button
                                                    type="button"
                                                    className="btn btn-primary btn-sm"
                                                    onClick={() => handleAddWindow(dayOfWeek)}
                                                >
                                                    Thêm khung
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn btn-secondary btn-sm"
                                                    onClick={() => {
                                                        setOpenAddDay(null);
                                                        setDayError({});
                                                    }}
                                                >
                                                    Hủy
                                                </button>
                                            </div>
                                        </div>

                                        <div className="avail-add-inline__hint">
                                            * Giờ kết thúc nhỏ hơn giờ bắt đầu = khung qua đêm (ví dụ: 19:00 – 06:00 sáng hôm sau).
                                        </div>

                                        {dayError[dayOfWeek] && (
                                            <div className="alert-error" style={{ margin: '10px 0 0' }}>
                                                {dayError[dayOfWeek]}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </React.Fragment>
                        );
                    })}

                    <p className="avail-notice">
                        Hệ thống tự cộng thêm {DEFAULT_TRAVEL_BUFFER_MINUTES} phút đệm di chuyển giữa hai ca và tự chặn ca trùng giờ — bạn không thể bị xếp hai ca chồng nhau.
                    </p>

                    {/* Hành động Lưu ngay dưới khung giờ rảnh */}
                    <div
                        style={{
                            marginTop: 20,
                            paddingTop: 18,
                            borderTop: '1px solid var(--border-hairline)',
                        }}
                    >
                        {saveOk && (
                            <div className="alert-success" style={{ margin: '0 0 14px' }}>
                                <CheckCircle2 size={18} /> Đã lưu lịch rảnh thành công.
                            </div>
                        )}
                        {saveError && (
                            <div className="alert-error" style={{ margin: '0 0 14px' }}>
                                {saveError}
                            </div>
                        )}

                        <div className="ui-row-between">
                            <p className="ui-muted-note" style={{ maxWidth: 460 }}>
                                Lịch rảnh dùng để Radar &amp; Job Board gợi ý việc phù hợp; hệ thống tự chặn ca trùng giờ.
                            </p>
                            <button
                                type="button"
                                className="btn btn-primary btn-lg"
                                disabled={!dirty || saving}
                                onClick={handleSave}
                                style={{ minWidth: 210 }}
                            >
                                {saving ? 'Đang lưu lịch rảnh…' : dirty ? 'Lưu thay đổi lịch rảnh' : 'Lưu lịch rảnh'}
                            </button>
                        </div>
                    </div>
                </div>

                {/* Thẻ Ca đã chốt sắp tới (Booked Shifts Overlay) */}
                {bookings.length > 0 && (
                    <div className="card avail-shifts-card">
                            <div className="avail-shifts-card__head">
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <h3 style={{ fontSize: 'var(--text-body-lg)', color: 'var(--navy)', margin: 0, fontWeight: 700 }}>
                                        Ca đã chốt sắp tới
                                    </h3>
                                    <span className="chip grey" style={{ fontSize: 'var(--text-caption)', padding: '1px 8px' }}>
                                        {bookings.length}
                                    </span>
                                </div>
                                <span className="chip grey" style={{ fontSize: 'var(--text-caption)', padding: '2px 8px' }}>Chỉ đọc</span>
                            </div>
                            <div className="avail-shifts-list">
                                {[...bookings]
                                    .sort((a, b) => a.date.localeCompare(b.date))
                                    .map((b) => (
                                        <div className="avail-shift-item" key={b.id}>
                                            <div className="avail-shift-item__top">
                                                <div className="avail-shift-item__title">
                                                    <span className="avail-shift-item__badge-icon">
                                                        <Activity size={18} />
                                                    </span>
                                                    <span className="avail-shift-item__service">
                                                        {b.serviceName}
                                                    </span>
                                                </div>
                                                <span className="chip teal" style={{ fontSize: 'var(--text-caption)', padding: '2px 8px', flexShrink: 0 }}>
                                                    {b.status === 'CONFIRMED' ? 'Đã xác nhận' : 'Đang trực'}
                                                </span>
                                            </div>

                                            <div className="avail-shift-item__grid">
                                                <div className="avail-shift-item__meta-col">
                                                    <CalendarIcon size={14} style={{ color: 'var(--blue)', flexShrink: 0 }} />
                                                    <span>{b.date.slice(8, 10)}/{b.date.slice(5, 7)}/{b.date.slice(0, 4)}</span>
                                                </div>
                                                <div className="avail-shift-item__meta-col">
                                                    <Clock size={14} style={{ color: 'var(--blue)', flexShrink: 0 }} />
                                                    <span>{formatWindow(b)}{isOvernight(b) ? ' (ca đêm)' : ''}</span>
                                                </div>
                                            </div>

                                            <div className="avail-shift-item__footer">
                                                <span className="avail-shift-item__order-tag">
                                                    <Tag size={13} style={{ color: 'var(--blue)' }} />
                                                    <span>Đơn <strong>{b.code}</strong></span>
                                                </span>
                                                <Link
                                                    to={`/shifts/${b.id || b.code}`}
                                                    className="btn btn-secondary btn-sm"
                                                    style={{ fontSize: 'var(--text-body)', marginLeft: 'auto' }}
                                                >
                                                    Xem chi tiết
                                                </Link>
                                            </div>
                                        </div>
                                    ))}
                        </div>
                    </div>
                )}
            </div>

            {/* Sticky Save Dock when unsaved edits exist */}
            {dirty && (
                <div className="sticky-save-bar" role="status">
                    <div>
                        <strong style={{ fontSize: 'var(--text-body-lg)' }}>Bạn có thay đổi lịch rảnh chưa lưu</strong>
                        <div style={{ fontSize: 'var(--text-caption)', opacity: 0.85 }}>
                            Lưu lại để hệ thống cập nhật gợi ý việc làm phù hợp khung giờ mới.
                        </div>
                    </div>
                    <button
                        type="button"
                        className="btn btn-primary"
                        style={{ background: '#fff', color: 'var(--ink-primary)' }}
                        disabled={saving}
                        onClick={handleSave}
                    >
                        {saving ? 'Đang lưu...' : 'Lưu thay đổi ngay'}
                    </button>
                </div>
            )}
        </div>
    );
};
