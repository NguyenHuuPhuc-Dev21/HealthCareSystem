import { useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Button } from '../../../components';
import { Accessibility, Bed, Check, Footprints, Home, Hospital, MapPin } from 'lucide-react';
import {
  LOCATION_OPTIONS,
  MOBILITY_OPTIONS,
  RELATIONSHIP_OPTIONS,
} from '../patient-profiles.types';
import type { MobilityStatus, PatientProfileDraft } from '../patient-profiles.types';
import { reverseGeocode } from '../../../lib/geocode';
import { ageFromBirthYear, validateDraft } from '../validation';
import type { DraftErrors } from '../validation';

interface PatientProfileFormProps {
  value: PatientProfileDraft;
  onChange: (next: PatientProfileDraft) => void;
  /** Gọi khi form hợp lệ và người dùng bấm submit */
  onContinue: () => void;
  onCancel?: () => void;
  cancelLabel?: string;
  submitLabel?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  submitting?: boolean;
  isModal?: boolean;
  /** Nội dung chèn ngay trước nút submit (vd. khối đồng ý ở P13) */
  beforeActions?: ReactNode;
  /** Nội dung sau nút submit (vd. vùng nguy hiểm ở P13) */
  footer?: ReactNode;
}

type GeoState = 'idle' | 'locating' | 'resolving' | 'error';
/** Kết quả đổi toạ độ → địa chỉ sau khi ghim: điền vào ô, gợi ý (ô đã có chữ của người dùng) hoặc không tìm được. */
type AddressLookup = { kind: 'filled' } | { kind: 'suggested'; address: string } | { kind: 'not-found' } | null;

function renderMobilityIcon(status: MobilityStatus) {
  switch (status) {
    case 'NORMAL':
      return <Footprints size={20} className="choice-icon" />;
    case 'PARTIAL':
      return <Accessibility size={20} className="choice-icon" />;
    case 'BEDRIDDEN':
      return <Bed size={20} className="choice-icon" />;
  }
}

/** SH3 · Bước 2 — Hồ sơ người được chăm sóc. Dữ liệu chỉ nằm ở client cho tới Bước 3. */
export function PatientProfileForm({
  value,
  onChange,
  onContinue,
  onCancel,
  cancelLabel = 'Hủy',
  submitLabel = 'Lưu & tiếp tục sang Bước 3',
  title = 'Bước 2 · Hồ sơ người được chăm sóc',
  subtitle = 'Thông tin này chỉ hiển thị cho điều dưỡng được phân ca và đội ngũ vận hành khi cần hỗ trợ.',
  submitting = false,
  isModal = false,
  beforeActions,
  footer,
}: PatientProfileFormProps) {
  const [errors, setErrors] = useState<DraftErrors>({});
  const [geo, setGeo] = useState<GeoState>('idle');
  const [lookup, setLookup] = useState<AddressLookup>(null);
  // Giá trị mới nhất của form: đổi toạ độ → địa chỉ mất ~1 giây, không được ghi đè chữ người dùng gõ trong lúc chờ.
  const latest = useRef(value);
  latest.current = value;
  // Địa chỉ do định vị điền lần trước: ghim lại thì được thay, còn chữ người dùng tự gõ thì không.
  const autoFilled = useRef<string | null>(null);

  const set = <K extends keyof PatientProfileDraft>(key: K, v: PatientProfileDraft[K]) => {
    onChange({ ...value, [key]: v });
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const age = ageFromBirthYear(value.birth_year);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateDraft(value);
    setErrors(found);
    const firstKey = Object.keys(found)[0];
    if (firstKey) {
      document.getElementById(`pp-${firstKey}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    onContinue();
  };

  const pinCurrentLocation = () => {
    if (!navigator.geolocation) {
      setGeo('error');
      return;
    }
    setGeo('locating');
    setLookup(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        onChange({ ...latest.current, lat, lng });
        if (errors.lat) setErrors((prev) => ({ ...prev, lat: undefined }));

        // Đổi toạ độ → địa chỉ chữ, điền sẵn để người dùng kiểm tra (không bắt gõ tay từ đầu).
        setGeo('resolving');
        const address = await reverseGeocode(lat, lng);
        setGeo('idle');
        if (!address) {
          setLookup({ kind: 'not-found' });
          return;
        }
        const current = latest.current.address_text.trim();
        if (!current || current === autoFilled.current) {
          autoFilled.current = address;
          onChange({ ...latest.current, lat, lng, address_text: address });
          setErrors((prev) => ({ ...prev, address_text: undefined }));
          setLookup({ kind: 'filled' });
        } else {
          setLookup({ kind: 'suggested', address });
        }
      },
      () => setGeo('error'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const applySuggestedAddress = (address: string) => {
    autoFilled.current = address;
    set('address_text', address);
    setLookup({ kind: 'filled' });
  };

  const fieldError = (key: keyof PatientProfileDraft) =>
    errors[key] ? <div className="field-error" role="alert">{errors[key]}</div> : null;

  return (
    <form
      className={`step-card${isModal ? ' step-card--modal' : ' card'}`}
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby={title ? 'pp-title' : undefined}
    >
      {!isModal && title && <h3 id="pp-title" className="step-card__title">{title}</h3>}
      {!isModal && subtitle && <p className="step-card__sub">{subtitle}</p>}

      {/* Mối quan hệ */}
      <div className="field" id="pp-relationship">
        <span className="field-label">Mối quan hệ với người được chăm sóc <span className="req">*</span></span>
        <div className="chip-select" role="radiogroup" aria-label="Mối quan hệ">
          {RELATIONSHIP_OPTIONS.map((opt) => {
            const selected = value.relationship === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={selected}
                className={selected ? 'selected' : undefined}
                onClick={() => set('relationship', opt.value)}
              >
                {opt.label}{selected && <Check size={14} style={{ marginLeft: 6, display: 'inline-block', verticalAlign: 'middle' }} />}
              </button>
            );
          })}
        </div>
        {fieldError('relationship')}
      </div>

      {/* Họ tên · Năm sinh · Cân nặng */}
      <div className="cols-3">
        <div className="field" id="pp-full_name">
          <label htmlFor="pp-name">Họ và tên người bệnh <span className="req">*</span></label>
          <input
            id="pp-name"
            className={`input${errors.full_name ? ' is-invalid' : ''}`}
            value={value.full_name}
            onChange={(e) => set('full_name', e.target.value)}
            autoComplete="off"
            maxLength={100}
            placeholder="Nguyễn Thị Hoa"
          />
          {fieldError('full_name')}
        </div>
        <div className="field" id="pp-birth_year">
          <label htmlFor="pp-year">Năm sinh <span className="req">*</span></label>
          <div className="input-suffix-wrap">
            <input
              id="pp-year"
              className={`input${errors.birth_year ? ' is-invalid' : ''}`}
              value={value.birth_year}
              onChange={(e) => set('birth_year', e.target.value.replace(/\D/g, '').slice(0, 4))}
              inputMode="numeric"
              placeholder="1948"
            />
            {age !== null && !errors.birth_year && <span className="input-suffix">{age} tuổi</span>}
          </div>
          {fieldError('birth_year')}
        </div>
        <div className="field" id="pp-weight_kg">
          <label htmlFor="pp-weight">Cân nặng (kg) <span className="req">*</span></label>
          <input
            id="pp-weight"
            className={`input${errors.weight_kg ? ' is-invalid' : ''}`}
            value={value.weight_kg}
            onChange={(e) => set('weight_kg', e.target.value.replace(/[^\d.,]/g, '').slice(0, 5))}
            inputMode="decimal"
            placeholder="52"
          />
          {fieldError('weight_kg')}
        </div>
      </div>

      {/* Mức độ vận động */}
      <div className="field" id="pp-mobility_status">
        <span className="field-label">Mức độ vận động <span className="req">*</span></span>
        <div className="choice-grid" role="radiogroup" aria-label="Mức độ vận động">
          {MOBILITY_OPTIONS.map((opt) => {
            const selected = value.mobility_status === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`choice${selected ? ' selected' : ''}`}
                onClick={() => set('mobility_status', opt.value)}
              >
                <h4>
                  <span className="choice-icon-wrap">{renderMobilityIcon(opt.value)}</span>
                  <span>{opt.title}</span>
                  {selected && <Check size={14} style={{ marginLeft: 6, display: 'inline-block', verticalAlign: 'middle' }} />}
                </h4>
                <p>{opt.description}</p>
              </button>
            );
          })}
        </div>
        {fieldError('mobility_status')}
      </div>

      {/* Tiền sử bệnh */}
      <div className="field" id="pp-medical_history">
        <label htmlFor="pp-history">Tiền sử bệnh & dị ứng <span className="req">*</span></label>
        <textarea
          id="pp-history"
          className={`input textarea${errors.medical_history ? ' is-invalid' : ''}`}
          rows={3}
          value={value.medical_history}
          onChange={(e) => set('medical_history', e.target.value)}
          maxLength={2000}
          placeholder="Bệnh nền, thuốc đang dùng, phẫu thuật gần đây, dị ứng thuốc…"
        />
        <div className="hint">Ghi rõ bệnh nền, phẫu thuật gần đây và mọi tiền sử dị ứng thuốc — điều dưỡng sẽ đọc trước khi nhận ca.</div>
        {fieldError('medical_history')}
      </div>

      {/* Bệnh truyền nhiễm */}
      <div className="infectious-box">
        <div className="infectious-box__text">
          <b id="pp-infectious-label">Nguy cơ bệnh truyền nhiễm</b>
          <p>Khai báo trung thực để điều dưỡng chuẩn bị đồ bảo hộ phù hợp (viêm gan B, lao, bệnh lây qua đường máu/hô hấp…).</p>
        </div>
        <span className={`chip ${value.is_infectious ? 'red' : 'teal'}`}>{value.is_infectious ? 'Có' : 'Không có'}</span>
        <button
          type="button"
          role="switch"
          aria-checked={value.is_infectious}
          aria-labelledby="pp-infectious-label"
          className={`toggle${value.is_infectious ? ' on' : ''}`}
          onClick={() => set('is_infectious', !value.is_infectious)}
        />
      </div>

      {/* Nơi chăm sóc */}
      <div className="field" id="pp-location_type">
        <span className="field-label">Nơi chăm sóc <span className="req">*</span></span>
        <div className="chip-select" role="radiogroup" aria-label="Nơi chăm sóc">
          {LOCATION_OPTIONS.map((opt) => {
            const selected = value.location_type === opt.value;
            const Icon = opt.value === 'HOSPITAL' ? Hospital : Home;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={selected}
                className={selected ? 'selected' : undefined}
                onClick={() => set('location_type', opt.value)}
              >
                <Icon size={16} style={{ marginRight: 6, display: 'inline-block', verticalAlign: 'middle' }} />
                {opt.label}
              </button>
            );
          })}
        </div>
        {fieldError('location_type')}
      </div>

      {/* Địa chỉ */}
      <div className="field" id="pp-address_text">
        <label htmlFor="pp-address">
          {value.location_type === 'HOSPITAL' ? 'Bệnh viện, khoa, số phòng' : 'Địa chỉ nơi chăm sóc'} <span className="req">*</span>
        </label>
        <input
          id="pp-address"
          className={`input${errors.address_text ? ' is-invalid' : ''}`}
          value={value.address_text}
          onChange={(e) => set('address_text', e.target.value)}
          maxLength={255}
          placeholder={
            value.location_type === 'HOSPITAL'
              ? 'Bệnh viện Đà Nẵng, khoa Nội tim mạch, phòng 305'
              : 'Số 25 Quang Trung, phường Hải Châu 1, quận Hải Châu, Đà Nẵng'
          }
        />
        {fieldError('address_text')}
        <div className="geo-row">
          {value.lat !== null ? (
            <span className="gps-chip"><span className="gps-dot" /> Đã ghim vị trí hiện tại</span>
          ) : (
            <span className="hint">Chưa ghim vị trí — bắt buộc để ghép điều dưỡng gần bạn.</span>
          )}
          <button
            type="button"
            className="link-button"
            onClick={pinCurrentLocation}
            disabled={geo === 'locating' || geo === 'resolving'}
          >
            {geo === 'locating'
              ? 'Đang lấy vị trí…'
              : geo === 'resolving'
                ? 'Đang tìm địa chỉ…'
                : value.lat !== null
                  ? 'Ghim lại'
                  : <><MapPin size={16} style={{ marginRight: 6 }} /> Ghim vị trí hiện tại</>}
          </button>
        </div>
        {lookup?.kind === 'filled' && (
          <div className="geo-note" role="status">
            Đã điền địa chỉ theo vị trí vừa ghim. Vui lòng kiểm tra và bổ sung số nhà, ngõ/hẻm
            {value.location_type === 'HOSPITAL' ? ', tên khoa, số phòng' : ''} nếu chưa đúng.
          </div>
        )}
        {lookup?.kind === 'suggested' && (
          <div className="geo-note" role="status">
            Địa chỉ theo vị trí vừa ghim: <b>{lookup.address}</b>{' '}
            <button type="button" className="link-button" onClick={() => applySuggestedAddress(lookup.address)}>
              Dùng địa chỉ này
            </button>
          </div>
        )}
        {lookup?.kind === 'not-found' && (
          <div className="geo-note geo-note--warn" role="status">
            Đã ghim vị trí nhưng chưa tìm được địa chỉ cho toạ độ này. Vui lòng nhập địa chỉ nơi chăm sóc.
          </div>
        )}
        {fieldError('lat')}
        {geo === 'error' && (
          <div className="field-error">Không lấy được vị trí. Hãy bật quyền vị trí của trình duyệt rồi thử lại.</div>
        )}
      </div>

      {beforeActions}

      <div className="step-card__actions">
        {onCancel && (
          <Button type="button" variant="secondary" size="lg" onClick={onCancel} disabled={submitting}>
            {cancelLabel}
          </Button>
        )}
        <Button type="submit" size="lg" loading={submitting}>{submitLabel}</Button>
      </div>

      {footer}
    </form>
  );
}
