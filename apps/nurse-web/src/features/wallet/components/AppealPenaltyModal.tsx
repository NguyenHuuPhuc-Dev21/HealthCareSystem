import React, { useState } from 'react';
import { AlertCircle, Camera, X } from 'lucide-react';
import type { DepositPenaltyDto } from '@healthcare-system/shared';
import { formatVND } from '../../../lib/formatters';
import { PENALTY_REASON_LABELS } from '../deposit-labels';
import { uploadPenaltyAppealEvidence } from '../deposit.api';
import { Modal, ModalCloseButton } from '../../../components';

export interface AppealPenaltyModalProps {
  penalty: DepositPenaltyDto;
  onClose: () => void;
  onSubmit: (reason: string, evidenceKeys?: string[]) => Promise<void>;
}

export const AppealPenaltyModal: React.FC<AppealPenaltyModalProps> = ({
  penalty,
  onClose,
  onSubmit,
}) => {
  const [reason, setReason] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [evidenceFiles, setEvidenceFiles] = useState<{ id: string; file: File; name: string }[]>([]);

  const isReasonValid = reason.trim().length >= 20;

  const handleSelectFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (evidenceFiles.length + files.length > 3) {
      setErrorMessage('Chỉ được đính kèm tối đa 3 tệp bằng chứng');
      e.target.value = '';
      return;
    }

    const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const newFiles: { id: string; file: File; name: string }[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!allowedTypes.has(file.type)) {
        setErrorMessage(`Tệp "${file.name}" không đúng định dạng. Chỉ hỗ trợ JPG, PNG, WEBP.`);
        e.target.value = '';
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        setErrorMessage(`Tệp "${file.name}" vượt quá giới hạn 10MB.`);
        e.target.value = '';
        return;
      }
      newFiles.push({
        id: `ev-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        name: file.name,
      });
    }
    setEvidenceFiles((prev) => [...prev, ...newFiles]);
    setErrorMessage(null);
    e.target.value = '';
  };

  const handleRemoveFile = (id: string) => {
    setEvidenceFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isReasonValid || submitting) return;

    setSubmitting(true);
    setErrorMessage(null);
    try {
      let evidenceKeys: string[] | undefined;
      if (evidenceFiles.length > 0) {
        const upRes = await uploadPenaltyAppealEvidence(
          penalty.transactionId,
          evidenceFiles.map((f) => f.file)
        );
        if (!upRes.success) {
          setErrorMessage(upRes.error?.message || 'Không thể tải ảnh minh chứng.');
          return;
        }
        evidenceKeys = upRes.data;
      }

      await onSubmit(reason.trim(), evidenceKeys);
      onClose();
    } catch (err: any) {
      if (err.code === 'APPEAL_WINDOW_CLOSED') {
        setErrorMessage('Khoản phạt này đã hết hạn khiếu nại (quá 3 ngày theo quy định).');
      } else {
        setErrorMessage(err.message || 'Lỗi gửi khiếu nại. Vui lòng thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open onClose={() => !submitting && onClose()} titleId="appeal-modal-title" maxWidth={540} closeOnBackdrop={!submitting}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 8 }}>
        <h3
          id="appeal-modal-title"
          style={{ fontSize: 'var(--text-title)', fontWeight: 900, color: 'var(--navy, var(--ink-primary))', margin: 0 }}
        >
          Khiếu nại khoản trừ ký quỹ
        </h3>
        <ModalCloseButton onClick={() => !submitting && onClose()} label="Đóng modal" />
      </div>
      <p style={{ fontSize: 'var(--text-body)', color: 'var(--text-secondary, var(--ink-secondary))', margin: '0 0 16px' }}>
          Yêu cầu sẽ được chuyển đến Admin thẩm tra. Nếu khiếu nại được chấp thuận, số tiền phạt sẽ được hoàn trả đầy đủ
          vào ký quỹ.
        </p>

        {/* Thông tin khoản phạt bị trừ */}
        <div
          style={{
            padding: '12px 14px',
            background: 'var(--surface-subtle, var(--surface-subtle))',
            borderRadius: 12,
            border: '1px solid var(--border-hairline, var(--border-hairline))',
            marginBottom: 18,
            fontSize: 'var(--text-body)',
            color: 'var(--navy, var(--ink-primary))',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ color: 'var(--text-secondary, var(--ink-secondary))' }}>Lý do phạt:</span>
            <b>{PENALTY_REASON_LABELS[penalty.reason] || penalty.reason}</b>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ color: 'var(--text-secondary, var(--ink-secondary))' }}>Mã đơn liên quan:</span>
            <b>{penalty.bookingCode || 'Không có'}</b>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-secondary, var(--ink-secondary))' }}>Số tiền trừ:</span>
            <b style={{ color: 'var(--alert-crimson)' }}>-{formatVND(penalty.amount)}</b>
          </div>
        </div>

        {errorMessage && (
          <div
            style={{
              padding: '10px 14px',
              background: 'var(--alert-crimson-soft)',
              color: 'var(--alert-crimson)',
              borderRadius: 8,
              fontSize: 'var(--text-body)',
              fontWeight: 600,
              marginBottom: 14,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <AlertCircle size={18} />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* Ô nhập lý do */}
          <div className="field" style={{ marginBottom: 16 }}>
            <label style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-body)', fontWeight: 700 }}>
              <span>Lý do khiếu nại (bắt buộc tối thiểu 20 ký tự)</span>
              <span style={{ color: isReasonValid ? 'var(--success)' : 'var(--alert-crimson)', fontWeight: 600 }}>
                {reason.trim().length} / 20
              </span>
            </label>
            <textarea
              className="input"
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Trình bày rõ lý do khách quan (sự cố bất khả kháng, có xác nhận từ bệnh viện hoặc khách hàng)..."
              style={{
                width: '100%',
                padding: '10px 12px',
                fontSize: 'var(--text-body)',
                borderRadius: 10,
                marginTop: 6,
              }}
            />
          </div>

          {/* Đính kèm bằng chứng */}
          <div style={{ marginBottom: 20 }}>
            <label style={{ display: 'block', fontSize: 'var(--text-body)', fontWeight: 700, marginBottom: 6 }}>
              Ảnh minh chứng (tối đa 3 ảnh)
            </label>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              {evidenceFiles.map((f) => (
                <div
                  key={f.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 10px',
                    background: 'var(--surface-subtle)',
                    borderRadius: 8,
                    fontSize: 'var(--text-caption)',
                    maxWidth: 160,
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {f.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveFile(f.id)}
                    style={{ background: 'transparent', border: 0, cursor: 'pointer', padding: 0 }}
                  >
                    <X size={14} color="#64748B" />
                  </button>
                </div>
              ))}

              {evidenceFiles.length < 3 && (
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    background: '#ffffff',
                    border: '1px dashed var(--border-hairline, var(--border-strong))',
                    borderRadius: 8,
                    fontSize: 'var(--text-caption)',
                    fontWeight: 700,
                    color: 'var(--brand-jade, var(--brand-jade))',
                    cursor: 'pointer',
                  }}
                >
                  <Camera size={16} />
                  <span>Chọn ảnh</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={handleSelectFiles} style={{ display: 'none' }} />
                </label>
              )}
            </div>
          </div>

          {/* Footer buttons */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={submitting}
              style={{ padding: '8px 18px', fontSize: 'var(--text-body)', borderRadius: 10 }}
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!isReasonValid || submitting}
              style={{
                padding: '8px 22px',
                fontSize: 'var(--text-body)',
                fontWeight: 800,
                borderRadius: 10,
              }}
            >
              {submitting ? 'Đang gửi...' : 'Gửi khiếu nại'}
            </button>
          </div>
        </form>
    </Modal>
  );
};
