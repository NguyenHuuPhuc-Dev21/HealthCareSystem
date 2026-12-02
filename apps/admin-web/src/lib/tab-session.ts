/**
 * Phiên đăng nhập chỉ sống khi còn ít nhất một tab của trang này đang mở.
 *
 * Token vẫn nằm trong localStorage (mọi chỗ đọc token giữ nguyên, các tab dùng chung một phiên), nhưng khi trang
 * được mở trong một phiên trình duyệt mới — tức là mọi tab của trang đã đóng — thì đăng xuất:
 *   - Tải lại trang (F5): sessionStorage của tab còn dấu → giữ đăng nhập.
 *   - Mở thêm tab khi tab khác vẫn mở: hỏi qua BroadcastChannel, tab đang mở trả lời → giữ đăng nhập.
 *   - Đóng hết tab rồi mở lại: không tab nào trả lời → báo backend thu hồi phiên (POST /auth/logout, nếu access
 *     token còn hạn) và xoá token trên máy → phải đăng nhập lại.
 */

const TAB_MARK = 'carenest-admin-tabs:this-tab';
const CHANNEL = 'carenest-admin-tabs';
const AUTH_KEYS = ['access_token', 'refresh_token', 'auth_user', 'auth_mfa_verified'];
const ASK_TIMEOUT_MS = 250;

function answerOtherTabs(): void {
  if (typeof BroadcastChannel === 'undefined') return;
  const bc = new BroadcastChannel(CHANNEL);
  bc.onmessage = (e) => {
    if (e.data === 'anyone-open?') bc.postMessage('open');
  };
}

function askOtherTabs(): Promise<boolean> {
  if (typeof BroadcastChannel === 'undefined') return Promise.resolve(false);
  return new Promise((resolve) => {
    const bc = new BroadcastChannel(CHANNEL);
    const done = (open: boolean) => {
      bc.close();
      resolve(open);
    };
    const timer = window.setTimeout(() => done(false), ASK_TIMEOUT_MS);
    bc.onmessage = (e) => {
      if (e.data === 'open') {
        window.clearTimeout(timer);
        done(true);
      }
    };
    bc.postMessage('anyone-open?');
  });
}

/** Gọi một lần trước khi dựng giao diện. */
export async function endSessionIfAllTabsWereClosed(): Promise<void> {
  try {
    if (sessionStorage.getItem(TAB_MARK) !== '1' && !(await askOtherTabs())) {
      const token = localStorage.getItem('access_token');
      if (token) {
        void fetch('/api/v1/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          keepalive: true,
        }).catch(() => undefined);
      }
      AUTH_KEYS.forEach((k) => localStorage.removeItem(k));
    }
    sessionStorage.setItem(TAB_MARK, '1');
  } catch {
    /* storage bị chặn — giữ cách cũ */
  }
  answerOtherTabs();
}
