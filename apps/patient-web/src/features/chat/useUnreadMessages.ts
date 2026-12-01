import { useEffect, useState } from 'react';
import { getConversations } from './conversations.api';

const POLL_MS = 30_000;
let lastTotal = 0;
const listeners = new Set<(n: number) => void>();

/** Cập nhật ngay số tin chưa đọc (vd. vừa mở một cuộc trò chuyện) cho mọi nơi đang hiển thị. */
export function setUnreadMessages(total: number): void {
  lastTotal = total;
  listeners.forEach((l) => l(total));
}

/** Số tin nhắn chưa đọc (huy hiệu mục "Tin nhắn") — hỏi lại máy chủ mỗi 30 giây và khi quay lại tab. */
export function useUnreadMessages(): number {
  const [total, setTotal] = useState(lastTotal);
  useEffect(() => {
    listeners.add(setTotal);
    let alive = true;
    const load = () =>
      getConversations().then((res) => {
        if (alive && res.success) setUnreadMessages(res.data.unreadTotal);
      });
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, POLL_MS);
    return () => {
      alive = false;
      listeners.delete(setTotal);
      window.clearInterval(timer);
    };
  }, []);
  return total;
}
