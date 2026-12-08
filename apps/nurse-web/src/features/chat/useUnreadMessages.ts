import { useEffect, useState } from 'react';
import { getConversations } from './conversations.api';

const POLL_MS = 30_000;
let lastTotal = 0;
const listeners = new Set<(n: number) => void>();

/** Cập nhật tức thì số tin chưa đọc trên mọi vị trí đang gắn badge. */
export function setUnreadMessages(total: number): void {
  lastTotal = Math.max(0, total);
  listeners.forEach((l) => l(lastTotal));
}

/** Số tin nhắn chưa đọc (huy hiệu mục "Tin nhắn") — đồng bộ lại mỗi 30 giây khi tab đang mở. */
export function useUnreadMessages(): number {
  const [total, setTotal] = useState(lastTotal);

  useEffect(() => {
    listeners.add(setTotal);
    let alive = true;

    const load = () =>
      getConversations()
        .then((res) => {
          if (alive && res.success && res.data) {
            setUnreadMessages(res.data.unreadTotal);
          }
        })
        .catch(() => undefined);

    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void load();
      }
    }, POLL_MS);

    return () => {
      alive = false;
      listeners.delete(setTotal);
      window.clearInterval(timer);
    };
  }, []);

  return total;
}
