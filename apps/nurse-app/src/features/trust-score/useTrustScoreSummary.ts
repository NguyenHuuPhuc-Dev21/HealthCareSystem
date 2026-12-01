import { useCallback, useEffect, useState } from 'react';
import { getTrustScore } from './trust-score.api';

export interface TrustScoreSummary {
  score: number;
  ratingAvg: number | null;
  ratingCount: number;
}

/**
 * Điểm uy tín + điểm sao thật từ GET /nurse/trust-score.
 * Không đọc session.profile.trust_score / rating_avg: khi chạy API thật, profile được dựng từ
 * GET /nurse/onboarding (mapStatusToProfile) và các trường này luôn là giá trị mặc định 100 / 0.
 */
export function useTrustScoreSummary(): { summary: TrustScoreSummary | null; reload: () => void } {
  const [summary, setSummary] = useState<TrustScoreSummary | null>(null);

  const reload = useCallback(() => {
    let alive = true;
    getTrustScore()
      .then((res) => {
        if (!alive || !res.success || !res.data) return;
        setSummary({
          score: res.data.score,
          ratingAvg: res.data.ratingAvg ?? null,
          ratingCount: res.data.ratingCount ?? 0,
        });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => reload(), [reload]);

  return { summary, reload };
}
