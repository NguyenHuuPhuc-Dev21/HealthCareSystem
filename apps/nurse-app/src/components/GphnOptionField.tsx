import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Check, ChevronDown, Search, X } from 'lucide-react-native';
import { tokens } from '../styles/tokens';

export interface GphnOptionFieldProps {
  label: string;
  required?: boolean;
  value: string;
  onChangeText: (val: string) => void;
  placeholder: string;
  options: readonly string[];
  modalTitle: string;
  accessibilityLabel?: string;
}

/**
 * Ô nhập có danh sách gợi ý chuẩn (tương đương <input list> + <datalist> trên nurse-web).
 * Vẫn cho gõ tự do khi GPHN cũ có tên cơ quan / phạm vi khác danh sách gợi ý.
 */
export const GphnOptionField: React.FC<GphnOptionFieldProps> = ({
  label,
  required = false,
  value,
  onChangeText,
  placeholder,
  options,
  modalTitle,
  accessibilityLabel,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.toLowerCase().includes(q));
  }, [options, query]);

  const handleSelect = (item: string) => {
    onChangeText(item);
    setOpen(false);
    setQuery('');
  };

  return (
    <View style={styles.fieldBox}>
      <Text style={styles.fieldLabel}>
        {label} {required ? <Text style={styles.requiredStar}>*</Text> : null}
      </Text>
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={tokens.colors.inkMuted}
          accessibilityLabel={accessibilityLabel || label}
        />
        <TouchableOpacity
          style={styles.pickerBtn}
          onPress={() => {
            setQuery('');
            setOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Chọn ${label}`}
        >
          <ChevronDown size={20} color={tokens.colors.brandJade} />
        </TouchableOpacity>
      </View>

      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{modalTitle}</Text>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={() => setOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Đóng danh sách gợi ý"
              >
                <X size={20} color={tokens.colors.inkSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.searchWrap}>
              <Search size={18} color={tokens.colors.inkMuted} />
              <TextInput
                style={styles.searchInput}
                value={query}
                onChangeText={setQuery}
                placeholder="Tìm nhanh trong danh sách..."
                placeholderTextColor={tokens.colors.inkMuted}
                autoFocus={false}
              />
            </View>

            <FlatList
              data={filteredOptions as string[]}
              keyExtractor={(item) => item}
              keyboardShouldPersistTaps="handled"
              style={styles.list}
              ListEmptyComponent={
                <Text style={styles.emptyText}>
                  Không tìm thấy gợi ý khớp. Bạn có thể đóng và gõ trực tiếp vào ô nhập.
                </Text>
              }
              renderItem={({ item }) => {
                const selected = item === value;
                return (
                  <TouchableOpacity
                    style={[styles.optionRow, selected && styles.optionRowSelected]}
                    onPress={() => handleSelect(item)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        selected && styles.optionTextSelected,
                      ]}
                    >
                      {item}
                    </Text>
                    {selected ? (
                      <Check size={18} color={tokens.colors.brandJade} />
                    ) : null}
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  fieldBox: {
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
    marginBottom: 6,
  },
  requiredStar: {
    color: tokens.colors.alertCrimson,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    minHeight: tokens.spacing.touchTargetMin,
    backgroundColor: tokens.colors.paper,
    borderWidth: 1.5,
    borderColor: tokens.colors.borderHairline,
    borderRadius: tokens.radii.sm,
    paddingHorizontal: 14,
    fontSize: tokens.type.bodyLg,
    color: tokens.colors.inkPrimary,
  },
  pickerBtn: {
    minWidth: tokens.spacing.touchTargetMin,
    minHeight: tokens.spacing.touchTargetMin,
    borderRadius: tokens.radii.sm,
    backgroundColor: tokens.colors.brandJadeSoft,
    borderWidth: 1.5,
    borderColor: tokens.colors.brandJade,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 42, 36, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    maxHeight: '78%',
    backgroundColor: tokens.colors.paper,
    borderTopLeftRadius: tokens.radii.lg,
    borderTopRightRadius: tokens.radii.lg,
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: {
    flex: 1,
    fontSize: tokens.type.title,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  closeBtn: {
    width: tokens.spacing.touchTargetMin,
    height: tokens.spacing.touchTargetMin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: tokens.spacing.touchTargetMin,
    backgroundColor: tokens.colors.canvas,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    borderRadius: tokens.radii.sm,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: tokens.type.body,
    color: tokens.colors.inkPrimary,
    paddingVertical: 8,
  },
  list: {
    flexGrow: 0,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: tokens.spacing.touchTargetMin,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.borderHairline,
  },
  optionRowSelected: {
    backgroundColor: tokens.colors.brandJadeSoft,
  },
  optionText: {
    flex: 1,
    fontSize: tokens.type.bodyLg,
    color: tokens.colors.inkPrimary,
    marginRight: 8,
  },
  optionTextSelected: {
    fontWeight: '700',
    color: tokens.colors.brandJadeDark,
  },
  emptyText: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
    textAlign: 'center',
    paddingVertical: 20,
  },
});
