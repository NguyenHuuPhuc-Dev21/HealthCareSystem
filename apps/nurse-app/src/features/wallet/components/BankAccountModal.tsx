import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AlertCircle,
  Building2,
  Check,
  ChevronDown,
  Search,
  X,
} from 'lucide-react-native';
import type { BankAccountDto } from '@healthcare-system/shared';
import { tokens } from '../../../styles/tokens';
import {
  getBanks,
  upsertBankAccount,
  type BankOptionDto,
} from '../wallet.api';

export interface BankAccountModalProps {
  visible: boolean;
  initial?: BankAccountDto | null;
  onClose: () => void;
  onSaved: (account: BankAccountDto) => void;
}

export function normalizeBankQuery(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function filterBanks(banks: BankOptionDto[], query: string): BankOptionDto[] {
  const q = normalizeBankQuery(query);
  if (!q) return banks;
  return banks.filter(
    (b) =>
      normalizeBankQuery(b.shortName).includes(q) ||
      normalizeBankQuery(b.code).includes(q) ||
      normalizeBankQuery(b.name).includes(q) ||
      b.bin.includes(q)
  );
}

export function validateBankAccountInput(input: {
  selectedBank: BankOptionDto | null;
  accountNumber: string;
  accountHolder: string;
}): string | null {
  const cleanAcc = input.accountNumber.trim();
  const cleanHolder = input.accountHolder.trim();

  if (!input.selectedBank) {
    return 'Vui lòng chọn ngân hàng từ danh sách.';
  }
  if (!/^[0-9]{6,30}$/.test(cleanAcc)) {
    return 'Số tài khoản chỉ gồm chữ số (6–30 số).';
  }
  if (cleanHolder.length < 2) {
    return 'Vui lòng nhập họ tên chủ tài khoản chính chủ.';
  }
  return null;
}

export const BankAccountModal: React.FC<BankAccountModalProps> = ({
  visible,
  initial,
  onClose,
  onSaved,
}) => {
  const [banks, setBanks] = useState<BankOptionDto[]>([]);
  const [banksLoading, setBanksLoading] = useState<boolean>(false);
  const [banksError, setBanksError] = useState<string | null>(null);

  const [selectedBank, setSelectedBank] = useState<BankOptionDto | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [bankQuery, setBankQuery] = useState<string>('');

  const [accountNumber, setAccountNumber] = useState<string>('');
  const [accountHolder, setAccountHolder] = useState<string>(initial?.accountHolder ?? '');
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;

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
  }, [visible, initial]);

  const filteredBanks = useMemo(
    () => filterBanks(banks, bankQuery),
    [banks, bankQuery]
  );

  const handleClose = () => {
    if (!saving) {
      onClose();
    }
  };

  const handleSubmit = async () => {
    if (saving) return;

    const validationError = validateBankAccountInput({
      selectedBank,
      accountNumber,
      accountHolder,
    });
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    if (!selectedBank) return;

    setSaving(true);
    setErrorMessage(null);
    try {
      const res = await upsertBankAccount({
        bankName: selectedBank.shortName,
        accountNumber: accountNumber.trim(),
        accountHolder: accountHolder.trim(),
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
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet} testID="bank-account-modal">
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.headerLeft}>
                <View style={styles.headerIconWrap}>
                  <Building2 size={20} color={tokens.colors.brandJade} />
                </View>
                <View style={styles.headerTextWrap}>
                  <Text style={styles.title}>
                    {initial ? 'Cập nhật tài khoản ngân hàng' : 'Thêm tài khoản ngân hàng'}
                  </Text>
                  <Text style={styles.subtitle}>
                    Tài khoản phải trùng tên chính chủ trên CCCD/GPHN của bạn
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={handleClose}
                disabled={saving}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Đóng"
              >
                <X size={20} color={tokens.colors.inkSecondary} />
              </TouchableOpacity>
            </View>

            {/* Error Banner */}
            {(errorMessage || banksError) ? (
              <View style={styles.errorBanner} testID="bank-account-modal-error">
                <AlertCircle size={18} color={tokens.colors.alertCrimson} />
                <Text style={styles.errorBannerText}>
                  {errorMessage || banksError}
                </Text>
              </View>
            ) : null}

            {/* Bank Selector */}
            <View style={styles.field}>
              <Text style={styles.label}>
                Ngân hàng <Text style={styles.requiredMark}>*</Text>
              </Text>
              <TouchableOpacity
                style={[
                  styles.selectorBtn,
                  dropdownOpen && styles.selectorBtnOpen,
                ]}
                onPress={() => setDropdownOpen((prev) => !prev)}
                disabled={banksLoading}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Chọn ngân hàng"
                testID="bank-selector-btn"
              >
                {banksLoading ? (
                  <View style={styles.selectorLoadingRow}>
                    <ActivityIndicator size="small" color={tokens.colors.brandJade} />
                    <Text style={styles.selectorPlaceholder}>
                      Đang tải danh sách ngân hàng...
                    </Text>
                  </View>
                ) : (
                  <Text
                    style={
                      selectedBank
                        ? styles.selectorValueText
                        : styles.selectorPlaceholder
                    }
                    numberOfLines={1}
                  >
                    {selectedBank
                      ? `${selectedBank.shortName} — ${selectedBank.name}`
                      : 'Chọn ngân hàng (Vietcombank, MBBank, BIDV...)'}
                  </Text>
                )}
                <ChevronDown
                  size={18}
                  color={tokens.colors.inkMuted}
                />
              </TouchableOpacity>

              {dropdownOpen ? (
                <View style={styles.dropdownBox} testID="bank-selector-dropdown">
                  <View style={styles.searchRow}>
                    <Search size={16} color={tokens.colors.inkMuted} />
                    <TextInput
                      style={styles.searchInput}
                      value={bankQuery}
                      onChangeText={setBankQuery}
                      placeholder="Tìm nhanh: VCB, MB, Techcombank, BIDV..."
                      placeholderTextColor={tokens.colors.inkMuted}
                      autoCorrect={false}
                      accessibilityLabel="Tìm kiếm ngân hàng"
                      testID="bank-search-input"
                    />
                  </View>

                  <ScrollView
                    style={styles.bankList}
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                  >
                    {filteredBanks.length === 0 ? (
                      <View style={styles.emptySearchWrap}>
                        <Text style={styles.emptySearchText}>
                          Không tìm thấy ngân hàng phù hợp với &ldquo;{bankQuery}&rdquo;
                        </Text>
                      </View>
                    ) : (
                      filteredBanks.map((bank) => {
                        const isSelected = selectedBank?.code === bank.code;
                        return (
                          <TouchableOpacity
                            key={bank.code}
                            style={[
                              styles.bankOption,
                              isSelected && styles.bankOptionSelected,
                            ]}
                            onPress={() => {
                              setSelectedBank(bank);
                              setDropdownOpen(false);
                              setBankQuery('');
                              setErrorMessage(null);
                            }}
                            activeOpacity={0.75}
                            accessibilityRole="button"
                            accessibilityState={{ selected: isSelected }}
                            testID={`bank-option-${bank.code}`}
                          >
                            <View style={styles.bankOptionTextCol}>
                              <View style={styles.bankOptionTitleRow}>
                                <Text
                                  style={[
                                    styles.bankOptionShortName,
                                    isSelected && styles.bankOptionShortNameSelected,
                                  ]}
                                >
                                  {bank.shortName}
                                </Text>
                                <Text style={styles.bankOptionCode}>{bank.code}</Text>
                              </View>
                              <Text style={styles.bankOptionFullName} numberOfLines={1}>
                                {bank.name}
                              </Text>
                            </View>
                            {isSelected ? (
                              <Check size={17} color={tokens.colors.brandJade} />
                            ) : null}
                          </TouchableOpacity>
                        );
                      })
                    )}
                  </ScrollView>
                </View>
              ) : null}
            </View>

            {/* Account Number */}
            <View style={styles.field}>
              <Text style={styles.label}>
                Số tài khoản <Text style={styles.requiredMark}>*</Text>
              </Text>
              <TextInput
                style={styles.textInput}
                value={accountNumber}
                onChangeText={(text) => {
                  setAccountNumber(text.replace(/\D/g, ''));
                  if (errorMessage) setErrorMessage(null);
                }}
                keyboardType="number-pad"
                placeholder="Nhập 6–30 chữ số"
                placeholderTextColor={tokens.colors.inkMuted}
                maxLength={30}
                accessibilityLabel="Số tài khoản"
                testID="bank-account-number-input"
              />
            </View>

            {/* Account Holder */}
            <View style={styles.field}>
              <Text style={styles.label}>
                Tên chủ tài khoản <Text style={styles.requiredMark}>*</Text>
              </Text>
              <TextInput
                style={styles.textInput}
                value={accountHolder}
                onChangeText={(text) => {
                  setAccountHolder(text);
                  if (errorMessage) setErrorMessage(null);
                }}
                autoCapitalize="characters"
                placeholder="Ví dụ: NGUYEN THI LAN"
                placeholderTextColor={tokens.colors.inkMuted}
                maxLength={150}
                accessibilityLabel="Tên chủ tài khoản"
                testID="bank-account-holder-input"
              />
            </View>

            {/* Actions */}
            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={handleClose}
                disabled={saving}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Hủy"
              >
                <Text style={styles.cancelBtnText}>Hủy</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.saveBtn,
                  (saving || banksLoading) && styles.saveBtnDisabled,
                ]}
                onPress={() => void handleSubmit()}
                disabled={saving || banksLoading}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Lưu tài khoản"
                testID="bank-account-save-btn"
              >
                {saving ? (
                  <ActivityIndicator size="small" color={tokens.colors.onAccent} />
                ) : (
                  <Text style={styles.saveBtnText}>Lưu tài khoản</Text>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxHeight: '90%',
    backgroundColor: tokens.colors.paper,
    borderRadius: tokens.radii.lg,
    padding: 20,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerIconWrap: {
    width: 40,
    height: 40,
    borderRadius: tokens.radii.sm,
    backgroundColor: tokens.colors.brandJadeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextWrap: {
    flex: 1,
  },
  title: {
    fontSize: tokens.type.title,
    fontWeight: '800',
    color: tokens.colors.inkPrimary,
  },
  subtitle: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
    marginTop: 2,
    lineHeight: 18,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: tokens.radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: tokens.radii.sm,
    backgroundColor: tokens.colors.alertCrimsonSoft,
    borderWidth: 1,
    borderColor: tokens.colors.alertCrimsonBorder,
    marginBottom: 14,
  },
  errorBannerText: {
    flex: 1,
    fontSize: tokens.type.body,
    color: tokens.colors.alertCrimson,
    fontWeight: '600',
  },
  field: {
    marginBottom: 14,
  },
  label: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
    marginBottom: 6,
  },
  requiredMark: {
    color: tokens.colors.alertCrimson,
  },
  selectorBtn: {
    minHeight: tokens.spacing.touchTargetMin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: tokens.radii.sm,
    borderWidth: 1,
    borderColor: tokens.colors.borderStrong,
    backgroundColor: tokens.colors.paper,
  },
  selectorBtnOpen: {
    borderColor: tokens.colors.brandJade,
  },
  selectorLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  selectorValueText: {
    flex: 1,
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  selectorPlaceholder: {
    flex: 1,
    fontSize: tokens.type.body,
    color: tokens.colors.inkMuted,
  },
  dropdownBox: {
    marginTop: 6,
    borderRadius: tokens.radii.md,
    borderWidth: 1,
    borderColor: tokens.colors.borderStrong,
    backgroundColor: tokens.colors.paper,
    overflow: 'hidden',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.borderHairline,
    backgroundColor: tokens.colors.subtle,
  },
  searchInput: {
    flex: 1,
    fontSize: tokens.type.body,
    color: tokens.colors.inkPrimary,
    paddingVertical: 4,
  },
  bankList: {
    maxHeight: 210,
  },
  emptySearchWrap: {
    padding: 14,
    alignItems: 'center',
  },
  emptySearchText: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkMuted,
    textAlign: 'center',
  },
  bankOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.subtle,
  },
  bankOptionSelected: {
    backgroundColor: tokens.colors.brandJadeSoft,
  },
  bankOptionTextCol: {
    flex: 1,
  },
  bankOptionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bankOptionShortName: {
    fontSize: tokens.type.body,
    fontWeight: '800',
    color: tokens.colors.inkPrimary,
  },
  bankOptionShortNameSelected: {
    color: tokens.colors.brandJade,
  },
  bankOptionCode: {
    fontSize: tokens.type.caption,
    fontWeight: '600',
    color: tokens.colors.inkMuted,
  },
  bankOptionFullName: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
    marginTop: 2,
  },
  textInput: {
    minHeight: tokens.spacing.touchTargetMin,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: tokens.radii.sm,
    borderWidth: 1,
    borderColor: tokens.colors.borderStrong,
    backgroundColor: tokens.colors.paper,
    fontSize: tokens.type.bodyLg,
    color: tokens.colors.inkPrimary,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  cancelBtn: {
    flex: 1,
    minHeight: tokens.spacing.touchTargetMin,
    borderRadius: tokens.radii.md,
    borderWidth: 1,
    borderColor: tokens.colors.borderStrong,
    backgroundColor: tokens.colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  saveBtn: {
    flex: 1.4,
    minHeight: tokens.spacing.touchTargetMin,
    borderRadius: tokens.radii.md,
    backgroundColor: tokens.colors.brandJade,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: {
    opacity: 0.6,
  },
  saveBtnText: {
    fontSize: tokens.type.body,
    fontWeight: '800',
    color: tokens.colors.onAccent,
  },
});
