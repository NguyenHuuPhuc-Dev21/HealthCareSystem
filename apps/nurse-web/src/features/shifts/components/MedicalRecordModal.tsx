import React, { useEffect, useId, useState } from 'react';
import { AlertTriangle, FileText, Lock, ShieldCheck, ZoomIn } from 'lucide-react';
import { Modal, ModalCloseButton } from '../../../components';
import { mobilityLabel } from '../../../lib/clinical-labels';
import { formatDateTime, formatIsoDate } from '../../../lib/formatters';
import {
  getBookingMedicalRecord,
  type MedicalRecordView,
  type RecordAccessBasis,
} from '../medical-record.api';

interface MedicalRecordModalProps {
  bookingId: string;
  bookingCode?: string;
  open: boolean;
  onClose: () => void;
}

function accessBasisLabel(basis: RecordAccessBasis): string {
  if (basis === 'ACTIVE_BOOKING') return 'Ca đang hiệu lực';
  if (basis === 'POST_CHECKOUT_WINDOW') return 'Cửa sổ đối soát 12h sau kết ca';
  return 'Gia hạn truy cập bởi Quản trị viên';
}

function genderLabel(gender: string | null): string {
  if (!gender) return 'Chưa cập nhật';
  const g = gender.toUpperCase();
  if (g === 'MALE' || g === 'NAM') return 'Nam';
  if (g === 'FEMALE' || g === 'NU' || g === 'NỮ') return 'Nữ';
  return gender;
}

export const MedicalRecordModal: React.FC<MedicalRecordModalProps> = ({
  bookingId,
  bookingCode,
  open,
  onClose,
}) => {
  const titleId = useId();
  const [record, setRecord] = useState<MedicalRecordView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (!open || !bookingId) return;
    let alive = true;
    setLoading(true);
    setError(null);
    setZoomed(false);

    getBookingMedicalRecord(bookingId)
      .then((res) => {
        if (!alive) return;
        if (res.success && res.data) {
          setRecord(res.data);
        } else {
          setRecord(null);
          setError(
            res.error?.message ??
              'Không thể truy cập hồ sơ bệnh án (có thể đã quá cửa sổ 12 giờ sau khi kết ca).',
          );
        }
      })
      .catch(() => {
        if (alive) setError('Lỗi kết nối khi tải hồ sơ bệnh án.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [open, bookingId]);

  if (!open) return null;

  return (
    <Modal open={open} onClose={onClose} titleId={titleId} maxWidth={680}>
      <div className="ui-card-pad-lg">
        <div className="ui-row-between" style={{ marginBottom: 14 }}>
          <div>
            <h2
              id={titleId}
              className="font-display"
              style={{ margin: 0, fontSize: 'var(--text-title)', color: 'var(--ink-primary)' }}
            >
              Hồ sơ bệnh án {bookingCode ? `· ${bookingCode}` : ''}
            </h2>
            <p className="ui-muted-note" style={{ marginTop: 4 }}>
              Quyền xem theo Luật BVDLCN — mọi lượt truy cập đều được ghi nhận nhật ký kiểm toán.
            </p>
          </div>
          <ModalCloseButton onClick={onClose} />
        </div>

        {loading && (
          <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--ink-secondary)' }}>
            Đang xác thực quyền truy cập và tải hồ sơ bệnh án…
          </div>
        )}

        {!loading && error && (
          <div className="ui-alert-banner ui-alert-banner--danger" role="alert">
            <div className="ui-row">
              <Lock size={19} strokeWidth={1.75} aria-hidden="true" />
              <span>{error}</span>
            </div>
          </div>
        )}

        {!loading && record && (
          <div className="ui-stack-md">
            <div className="ui-alert-banner ui-alert-banner--info" style={{ marginBottom: 0 }}>
              <div className="ui-row">
                <ShieldCheck size={18} strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {accessBasisLabel(record.access.basis)}
                  {record.access.accessUntil
                    ? ` · Hết hạn truy cập: ${formatDateTime(record.access.accessUntil)}`
                    : ''}
                </span>
              </div>
            </div>

            {record.patient.isInfectious && (
              <div className="ui-alert-banner ui-alert-banner--warning" style={{ marginBottom: 0 }}>
                <div className="ui-row">
                  <AlertTriangle size={18} strokeWidth={1.75} aria-hidden="true" />
                  <span>Cảnh báo kiểm soát nhiễm khuẩn: Người bệnh có ghi nhận bệnh lý truyền nhiễm.</span>
                </div>
              </div>
            )}

            <div className="card ui-card-pad ui-stack-sm">
              <div className="ui-row-between">
                <span className="ui-muted-note">Họ tên người bệnh</span>
                <strong style={{ color: 'var(--ink-primary)' }}>{record.patient.fullName}</strong>
              </div>
              <div className="ui-row-between">
                <span className="ui-muted-note">Ngày sinh / Giới tính</span>
                <span style={{ color: 'var(--ink-primary)' }}>
                  {record.patient.dob ? formatIsoDate(record.patient.dob) : 'Chưa cập nhật'} ·{' '}
                  {genderLabel(record.patient.gender)}
                </span>
              </div>
              <div className="ui-row-between">
                <span className="ui-muted-note">Cân nặng / Vận động</span>
                <span style={{ color: 'var(--ink-primary)' }}>
                  {record.patient.weightKg ? `${record.patient.weightKg} kg` : 'Chưa cập nhật'} ·{' '}
                  {mobilityLabel(record.patient.mobilityStatus)}
                </span>
              </div>
              {record.patient.addressText && (
                <div className="ui-row-between">
                  <span className="ui-muted-note">Địa chỉ chăm sóc</span>
                  <span style={{ color: 'var(--ink-primary)', textAlign: 'right' }}>
                    {record.patient.addressText}
                  </span>
                </div>
              )}
              <div style={{ paddingTop: 8, borderTop: '1px solid var(--border-hairline)' }}>
                <div className="ui-muted-note" style={{ fontWeight: 700, marginBottom: 4 }}>
                  Tiền sử bệnh lý &amp; lưu ý lâm sàng
                </div>
                <p style={{ margin: 0, color: 'var(--ink-primary)', lineHeight: 1.55 }}>
                  {record.patient.medicalHistory || 'Gia đình chưa ghi chú tiền sử bệnh lý.'}
                </p>
              </div>
            </div>

            {record.prescription && (
              <div className="card ui-card-pad ui-stack-sm">
                <div className="ui-row-between">
                  <div className="inline-icon-text" style={{ fontWeight: 700, color: 'var(--ink-primary)' }}>
                    <FileText size={17} strokeWidth={1.75} color="var(--brand-jade)" aria-hidden="true" />
                    <span>Ảnh y lệnh / Đơn thuốc đính kèm</span>
                  </div>
                  {record.prescription.issuedDate && (
                    <span className="ui-muted-note">
                      Ngày kê: {formatIsoDate(record.prescription.issuedDate)}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  style={{
                    border: '1px solid var(--border-hairline)',
                    borderRadius: 12,
                    overflow: 'hidden',
                    background: 'var(--surface-canvas)',
                    padding: 0,
                    cursor: 'zoom-in',
                  }}
                  aria-label={zoomed ? 'Thu nhỏ ảnh y lệnh' : 'Phóng to ảnh y lệnh'}
                >
                  <img
                    src={record.prescription.imageUrl}
                    alt="Ảnh y lệnh người bệnh"
                    style={{
                      display: 'block',
                      width: '100%',
                      maxHeight: zoomed ? 720 : 280,
                      objectFit: 'contain',
                    }}
                  />
                </button>
                <div className="ui-muted-note inline-icon-text">
                  <ZoomIn size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>Bấm vào ảnh để {zoomed ? 'thu nhỏ' : 'phóng to'} đối chiếu bản gốc tại chỗ.</span>
                </div>
              </div>
            )}
          </div>
        )}

        <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Đóng
          </button>
        </div>
      </div>
    </Modal>
  );
};
