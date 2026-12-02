import type { CSSProperties } from 'react';

interface TimeInput24Props {
  /** 'HH:MM' (24 giờ) hoặc '' khi chưa chọn. */
  value: string;
  onChange: (value: string) => void;
  /** Tên đọc cho trình đọc màn hình, vd. "Giờ bắt đầu". */
  ariaLabel?: string;
  /** Gắn cho ô chọn giờ — để <label htmlFor> trỏ tới. */
  id?: string;
  disabled?: boolean;
  /** Bước phút (mặc định 5). Giá trị lệch bước (dữ liệu cũ) vẫn hiện đúng. */
  minuteStep?: number;
  /** Cho chọn "24:00" = hết ngày (lưu thành '23:59' — quy ước "đến nửa đêm" của lịch rảnh). */
  endOfDay?: boolean;
  className?: string;
  selectClassName?: string;
  selectStyle?: CSSProperties;
}

const pad = (n: number) => String(n).padStart(2, '0');
const END_OF_DAY = '23:59';

/**
 * Ô chọn giờ luôn theo 24 giờ (00–23 : 00–55).
 * Thay cho <input type="time">: trình duyệt hiển thị ô đó theo ngôn ngữ của máy (máy cài tiếng Anh → SA/CH, AM/PM),
 * không ép được sang 24 giờ bằng thuộc tính lang.
 */
export function TimeInput24({
  value,
  onChange,
  ariaLabel = 'Giờ',
  id,
  disabled,
  minuteStep = 5,
  endOfDay = false,
  className,
  selectClassName,
  selectStyle,
}: TimeInput24Props) {
  const isEnd = endOfDay && value === END_OF_DAY;
  const [h = '', m = ''] = value ? value.split(':') : [];
  const hour = isEnd ? '24' : h;
  const minute = isEnd ? '00' : m;

  const hours = Array.from({ length: 24 }, (_, i) => pad(i));
  if (endOfDay) hours.push('24');
  const minutes = Array.from({ length: Math.ceil(60 / minuteStep) }, (_, i) => pad(i * minuteStep));
  if (minute && !minutes.includes(minute)) {
    minutes.push(minute);
    minutes.sort();
  }

  const setHour = (next: string) => {
    if (!next) return onChange('');
    if (next === '24') return onChange(END_OF_DAY);
    onChange(`${next}:${minute && !isEnd ? minute : '00'}`);
  };
  const setMinute = (next: string) => onChange(`${hour && hour !== '24' ? hour : '00'}:${next}`);

  return (
    <span
      role="group"
      aria-label={ariaLabel}
      className={className}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
    >
      <select
        id={id}
        aria-label={`${ariaLabel} — giờ`}
        className={selectClassName}
        style={selectStyle}
        value={hour}
        disabled={disabled}
        onChange={(e) => setHour(e.target.value)}
      >
        {!hour && <option value="">--</option>}
        {hours.map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </select>
      <span aria-hidden="true" style={{ fontWeight: 700 }}>:</span>
      <select
        aria-label={`${ariaLabel} — phút`}
        className={selectClassName}
        style={selectStyle}
        value={minute}
        disabled={disabled || isEnd}
        onChange={(e) => setMinute(e.target.value)}
      >
        {!minute && <option value="">--</option>}
        {minutes.map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </select>
    </span>
  );
}
