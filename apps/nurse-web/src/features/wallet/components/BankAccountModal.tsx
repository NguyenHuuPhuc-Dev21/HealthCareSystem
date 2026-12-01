import React, { useEffect, useId, useState } from 'react';
import { AlertCircle, Building2 } from 'lucide-react';
import type { BankAccountDto } from '@healthcare-system/shared';
import { Button, Modal, ModalCloseButton } from '../../../components';
import { upsertBankAccount } from '../wallet.api';

export interface BankAccountModalProps {
  open: boolean;
  initial?: BankAccountDto | null;
  onClose: () => void;
  onSaved: (account: BankAccountDto) => void;
}

export const BankAccountModal: React.FC<BankAccountModalProps> = ({
  open,
  initial,
  onClose,
  onSaved,
}) => {
  const titleId = useId();
  const baseId = useId();

  const [bankName, setBankName] = useState(initial?.bankName ?? '');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolder, setAccountHolder] = useState(initial?.accountHolder ?? '');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setBankName(initial?.bankName ?? '');
      setAccountNumber('');
      setAccountHolder(initial?.accountHolder ?? '');
      setErrorMessage(null);
    }
  }, [open, initial]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const cleanBank = bankName.trim();
    const cleanAcc = accountNumber.trim();
    const cleanHolder = accountHolder.trim();

    if (cleanBank.length < 2) {
      setErrorMessage('Vui lòng nhập tên ngân hàng (tối thiểu 2 ký tự).');
      return;
    }
    if (!/^[0-9]{6,30}$/.test(cleanAcc)) {
      setErrorMessage('Số tài khoản chỉ gồm chữ số (6–30 số).');
      return;
    }
    if (cleanHolder.length < 2) {
      setErrorMessage('Vui lòng nhập họ tên chủ tài khoản chính chủ.');
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    try {
      const res = await upsertBankAccount({
        bankName: cleanBank,
        accountNumber: cleanAcc,
        accountHolder: cleanHolder,
      });
      if (res.success && res.data) {
        onSaved(res.data);
        onClose();
      } else {
        setErrorMessage(res.error?.message || 'Không thể lưu tài khoản ngân hàng.');
      }
    } catch {
      setErrorMessage('Lỗi kết nối máy chủ. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      titleId={titleId}
      maxWidth={500}
      closeOnBackdrop={!saving}
    >
      <div style={{ padding: '22px 24px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: 'var(--brand-jade-soft)',
                color: 'var(--brand-jade)',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <Building2 size={20} aria-hidden="true" />
            </div>
            <div>
              <h2
                id={titleId}
                style={{
                  margin: 0,
                  fontSize: 'var(--text-title)',
                  fontWeight: 800,
                  color: 'var(--ink-primary)',
                }}
              >
                {initial ? 'Cập nhật tài khoản ngân hàng' : 'Thêm tài khoản ngân hàng'}
              </h2>
              <p
                style={{
                  margin: '2px 0 0',
                  fontSize: 'var(--text-caption)',
                  color: 'var(--ink-secondary)',
                }}
              >
                Tài khoản phải trùng tên chính chủ trên CCCD/GPHN của bạn
              </p>
            </div>
          </div>
          <ModalCloseButton onClick={() => !saving && onClose()} label="Đóng" />
        </div>

        {errorMessage && (
          <div
            role="alert"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 14px',
              borderRadius: 10,
              background: 'var(--alert-crimson-soft)',
              color: 'var(--alert-crimson)',
              border: '1px solid var(--alert-crimson-border)',
              fontSize: 'var(--text-body)',
              marginBottom: 14,
            }}
          >
            <AlertCircle size={18} style={{ flexShrink: 0 }} aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="field" style={{ marginBottom: 14 }}>
            <label htmlFor={`${baseId}-bank`} style={{ fontWeight: 600, fontSize: 'var(--text-body)' }}>
              Tên ngân hàng <span style={{ color: 'var(--alert-crimson)' }}>*</span>
            </label>
            <input
              id={`${baseId}-bank`}
              type="text"
              className="input"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="Ví dụ: Vietcombank, MB Bank, Techcombank"
              maxLength={100}
              required
              style={{ marginTop: 6 }}
            />
          </div>

          <div className="field" style={{ marginBottom: 14 }}>
            <label htmlFor={`${baseId}-acc`} style={{ fontWeight: 600, fontSize: 'var(--text-body)' }}>
              Số tài khoản <span style={{ color: 'var(--alert-crimson)' }}>*</span>
            </label>
            <input
              id={`${baseId}-acc`}
              type="text"
              inputMode="numeric"
              className="input tabular-nums"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
              placeholder="Nhập 6–30 chữ số"
              maxLength={30}
              required
              style={{ marginTop: 6 }}
            />
          </div>

          <div className="field" style={{ marginBottom: 20 }}>
            <label htmlFor={`${baseId}-holder`} style={{ fontWeight: 600, fontSize: 'var(--text-body)' }}>
              Tên chủ tài khoản <span style={{ color: 'var(--alert-crimson)' }}>*</span>
            </label>
            <input
              id={`${baseId}-holder`}
              type="text"
              className="input"
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
              placeholder="Ví dụ: NGUYEN THI LAN"
              maxLength={150}
              required
              style={{ marginTop: 6 }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={saving}
            >
              Hủy
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Đang lưu...' : 'Lưu tài khoản'}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
};
