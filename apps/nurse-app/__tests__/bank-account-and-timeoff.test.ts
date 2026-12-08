import type { TimeOffException } from '@healthcare-system/shared';
import {
  getBankAccount,
  getBanks,
  resetWalletMockState,
  upsertBankAccount,
  type BankOptionDto,
} from '../src/features/wallet/wallet.api';
import {
  filterBanks,
  validateBankAccountInput,
} from '../src/features/wallet/components/BankAccountModal';
import {
  findActiveTimeOff,
  getActiveTimeOff,
  isTimeOffNow,
} from '../src/features/availability/availability.api';

describe('Bank Account Selector & Upsert (nurse-app)', () => {
  beforeEach(() => {
    resetWalletMockState();
    jest.clearAllMocks();
  });

  it('loads Vietnam bank options from getBanks()', async () => {
    const res = await getBanks();
    expect(res.success).toBe(true);
    expect(res.data.length).toBeGreaterThanOrEqual(10);
    expect(res.data.some((b) => b.code === 'VCB' && b.shortName === 'Vietcombank')).toBe(true);
    expect(res.data.some((b) => b.code === 'MB' && b.shortName === 'MBBank')).toBe(true);
  });

  it('filters banks by shortName, code, Vietnamese name (diacritic-insensitive), and BIN', async () => {
    const { data: banks } = await getBanks();

    expect(filterBanks(banks, 'vcb').map((b) => b.code)).toContain('VCB');
    expect(filterBanks(banks, '970422').map((b) => b.code)).toEqual(['MB']);
    expect(filterBanks(banks, 'ngoai thuong').map((b) => b.code)).toEqual(['VCB']);
    expect(filterBanks(banks, 'techcombank').map((b) => b.code)).toEqual(['TCB']);
    expect(filterBanks(banks, '')).toHaveLength(banks.length);
  });

  it('validates bank selection, account number, and holder name', () => {
    const vcb: BankOptionDto = {
      code: 'VCB',
      bin: '970436',
      shortName: 'Vietcombank',
      name: 'Ngân hàng TMCP Ngoại thương Việt Nam',
    };

    expect(
      validateBankAccountInput({
        selectedBank: null,
        accountNumber: '1234567890',
        accountHolder: 'NGUYEN THI LAN',
      })
    ).toBe('Vui lòng chọn ngân hàng từ danh sách.');

    expect(
      validateBankAccountInput({
        selectedBank: vcb,
        accountNumber: '12345',
        accountHolder: 'NGUYEN THI LAN',
      })
    ).toBe('Số tài khoản chỉ gồm chữ số (6–30 số).');

    expect(
      validateBankAccountInput({
        selectedBank: vcb,
        accountNumber: '1234567890',
        accountHolder: 'A',
      })
    ).toBe('Vui lòng nhập họ tên chủ tài khoản chính chủ.');

    expect(
      validateBankAccountInput({
        selectedBank: vcb,
        accountNumber: '1234567890',
        accountHolder: 'NGUYEN THI LAN',
      })
    ).toBeNull();
  });

  it('upserts bank account and masks account number in mock mode', async () => {
    const res = await upsertBankAccount({
      bankName: 'MBBank',
      accountNumber: '0987654321',
      accountHolder: 'NGUYEN THI LAN',
    });

    expect(res.success).toBe(true);
    expect(res.data).toEqual({
      bankName: 'MBBank',
      accountMasked: '******4321',
      accountHolder: 'NGUYEN THI LAN',
    });

    const fetched = await getBankAccount();
    expect(fetched.success).toBe(true);
    expect(fetched.data).toEqual(res.data);
  });
});

describe('Active Time-Off Detection for Radar Auto-Pause (nurse-app)', () => {
  it('detects full-day time-off on current Vietnam date', () => {
    // 2026-12-08 10:30 VN time = 2026-12-08T03:30:00Z
    const now = new Date('2026-12-08T03:30:00.000Z');
    const timeOff: TimeOffException[] = [
      {
        id: 'to-full',
        specificDate: '2026-12-08',
        startTime: '00:00',
        endTime: '23:59',
      },
    ];

    expect(findActiveTimeOff(timeOff, now)?.id).toBe('to-full');
    expect(getActiveTimeOff(timeOff, now)?.id).toBe('to-full');
    expect(isTimeOffNow(timeOff, now)).toBe(true);
  });

  it('detects partial-day time-off window (start inclusive, end exclusive)', () => {
    const timeOff: TimeOffException[] = [
      {
        id: 'to-morning',
        specificDate: '2026-12-08',
        startTime: '08:00',
        endTime: '12:00',
      },
    ];

    // 07:59 VN = 00:59Z -> before window
    expect(isTimeOffNow(timeOff, new Date('2026-12-08T00:59:00.000Z'))).toBe(false);
    // 08:00 VN = 01:00Z -> inclusive start
    expect(findActiveTimeOff(timeOff, new Date('2026-12-08T01:00:00.000Z'))?.id).toBe('to-morning');
    // 11:59 VN = 04:59Z -> inside window
    expect(isTimeOffNow(timeOff, new Date('2026-12-08T04:59:00.000Z'))).toBe(true);
    // 12:00 VN = 05:00Z -> exclusive end
    expect(isTimeOffNow(timeOff, new Date('2026-12-08T05:00:00.000Z'))).toBe(false);
  });

  it('ignores time-off on other dates and empty lists', () => {
    const now = new Date('2026-12-08T03:30:00.000Z');
    expect(findActiveTimeOff([], now)).toBeNull();
    expect(
      isTimeOffNow(
        [
          {
            id: 'to-other-day',
            specificDate: '2026-12-09',
            startTime: '00:00',
            endTime: '23:59',
          },
        ],
        now
      )
    ).toBe(false);
  });
});
