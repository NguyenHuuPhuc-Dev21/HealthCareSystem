import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertCircle, Building2, Check, ChevronDown, Search } from 'lucide-react';
import type { BankAccountDto } from '@healthcare-system/shared';
import { Button, Modal, ModalCloseButton } from '../../../components';
import { getBanks, upsertBankAccount, type BankOptionDto } from '../wallet.api';

export interface BankAccountModalProps {
  open: boolean;
  initial?: BankAccountDto | null;
  onClose: () => void;
  onSaved: (account: BankAccountDto) => void;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export const BankAccountModal: React.FC<BankAccountModalProps> = ({
  open,
  initial,
  onClose,
  onSaved,
}) => {
  const titleId = useId();
  const baseId = useId();
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [banks, setBanks] = useState<BankOptionDto[]>([]);
  const [banksLoading, setBanksLoading] = useState(false);
  const [banksError, setBanksError] = useState<string | null>(null);

  const [selectedBank, setSelectedBank] = useState<BankOptionDto | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [bankQuery, setBankQuery] = useState('');

  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolder, setAccountHolder] = useState(initial?.accountHolder ?? '');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    setAccountNumber('');
    setAccountHolder(initial?.accountHolder ?? '');
    setErrorMessage(null);
    setDropdownOpen(false);
    setBankQuery('');

    let cancelled = false;
    setBanksLoading(true);
    setBanksError(null);

    getBanks()
      .then((res) => {
        if (cancelled) return;
        if (res.success && res.data) {
          setBanks(res.data);
          if (initial?.bankName) {
            const matched = res.data.find(
              (b) => b.shortName.toLowerCase() === initial.bankName.toLowerCase()
            );
            setSelectedBank(matched ?? null);
          } else {
            setSelectedBank(null);
          }
        } else {
          setBanksError(res.error?.message || 'Không thể tải danh sách ngân hàng.');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBanksError('Lỗi kết nối khi tải danh sách ngân hàng.');
        }
      })
      .finally(() => {
        if (!cancelled) setBanksLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, initial]);

  useEffect(() => {
    if (!dropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [dropdownOpen]);

  const filteredBanks = useMemo(() => {
    const q = normalizeText(bankQuery);
    if (!q) return banks;
    return banks.filter(
      (b) =>
        normalizeText(b.shortName).includes(q) ||
        normalizeText(b.code).includes(q) ||
        normalizeText(b.name).includes(q) ||
        b.bin.includes(q)
    );
  }, [banks, bankQuery]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const cleanAcc = accountNumber.trim();
    const cleanHolder = accountHolder.trim();

    if (!selectedBank) {
      setErrorMessage('Vui lòng chọn ngân hàng từ danh sách.');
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
        bankName: selectedBank.shortName,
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
      maxWidth={520}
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

        {(errorMessage || banksError) && (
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
            <span>{errorMessage || banksError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* Searchable Bank Dropdown */}
          <div className="field" style={{ marginBottom: 14, position: 'relative' }} ref={dropdownRef}>
            <label htmlFor={`${baseId}-bank-btn`} style={{ fontWeight: 600, fontSize: 'var(--text-body)' }}>
              Ngân hàng <span style={{ color: 'var(--alert-crimson)' }}>*</span>
            </label>

            <button
              id={`${baseId}-bank-btn`}
              type="button"
              disabled={banksLoading}
              aria-expanded={dropdownOpen}
              aria-haspopup="listbox"
              onClick={() => setDropdownOpen((v) => !v)}
              className="input"
              style={{
                marginTop: 6,
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                textAlign: 'left',
                cursor: banksLoading ? 'wait' : 'pointer',
                minHeight: 44,
                background: 'var(--surface-card, #ffffff)',
              }}
            >
              <span
                style={{
                  color: selectedBank ? 'var(--ink-primary)' : 'var(--ink-muted)',
                  fontWeight: selectedBank ? 700 : 400,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {banksLoading
                  ? 'Đang tải danh sách ngân hàng...'
                  : selectedBank
                    ? `${selectedBank.shortName} — ${selectedBank.name}`
                    : 'Chọn ngân hàng (Vietcombank, MBBank, BIDV...)'}
              </span>
              <ChevronDown
                size={18}
                style={{
                  flexShrink: 0,
                  color: 'var(--ink-muted)',
                  transform: dropdownOpen ? 'rotate(180deg)' : 'none',
                  transition: 'transform 0.15s ease',
                }}
                aria-hidden="true"
              />
            </button>

            {dropdownOpen && (
              <div
                role="listbox"
                aria-label="Danh sách ngân hàng Việt Nam"
                style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  zIndex: 40,
                  marginTop: 6,
                  background: '#ffffff',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 12,
                  boxShadow: '0 10px 30px rgba(0, 0, 0, 0.12)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    padding: '8px 10px',
                    borderBottom: '1px solid var(--border-hairline)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    background: 'var(--surface-subtle)',
                  }}
                >
                  <Search size={16} style={{ color: 'var(--ink-muted)', flexShrink: 0 }} aria-hidden="true" />
                  <input
                    type="text"
                    autoFocus
                    value={bankQuery}
                    onChange={(e) => setBankQuery(e.target.value)}
                    placeholder="Tìm nhanh: VCB, MB, Techcombank, BIDV..."
                    aria-label="Tìm kiếm ngân hàng"
                    style={{
                      width: '100%',
                      border: 0,
                      outline: 'none',
                      background: 'transparent',
                      fontSize: 'var(--text-body)',
                      color: 'var(--ink-primary)',
                    }}
                  />
                </div>

                <div style={{ maxHeight: 240, overflowY: 'auto', padding: '4px 0' }}>
                  {filteredBanks.length === 0 ? (
                    <div
                      style={{
                        padding: '14px 16px',
                        textAlign: 'center',
                        fontSize: 'var(--text-caption)',
                        color: 'var(--ink-muted)',
                      }}
                    >
                      Không tìm thấy ngân hàng phù hợp với &ldquo;{bankQuery}&rdquo;
                    </div>
                  ) : (
                    filteredBanks.map((bank) => {
                      const isSelected = selectedBank?.code === bank.code;
                      return (
                        <button
                          key={bank.code}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            setSelectedBank(bank);
                            setDropdownOpen(false);
                            setBankQuery('');
                            setErrorMessage(null);
                          }}
                          style={{
                            width: '100%',
                            border: 0,
                            background: isSelected ? 'var(--brand-jade-soft)' : 'transparent',
                            padding: '9px 14px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            textAlign: 'left',
                            cursor: 'pointer',
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span
                                style={{
                                  fontWeight: 800,
                                  fontSize: 'var(--text-body)',
                                  color: isSelected ? 'var(--brand-jade)' : 'var(--ink-primary)',
                                }}
                              >
                                {bank.shortName}
                              </span>
                              <span
                                style={{
                                  fontSize: 'var(--text-caption)',
                                  color: 'var(--ink-muted)',
                                  fontWeight: 600,
                                }}
                              >
                                {bank.code}
                              </span>
                            </div>
                            <div
                              style={{
                                fontSize: 'var(--text-caption)',
                                color: 'var(--ink-secondary)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {bank.name}
                            </div>
                          </div>
                          {isSelected && (
                            <Check size={17} style={{ color: 'var(--brand-jade)', flexShrink: 0 }} aria-hidden="true" />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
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
            <Button type="submit" variant="primary" disabled={saving || banksLoading}>
              {saving ? 'Đang lưu...' : 'Lưu tài khoản'}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
};
