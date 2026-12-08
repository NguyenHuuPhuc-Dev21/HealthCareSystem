import React from 'react';

interface SkeletonBlockProps {
  width?: string | number;
  height?: number;
  radius?: number;
  className?: string;
}

/** Khối skeleton cơ bản tuân thủ hệ màu Clinical Chalk & prefers-reduced-motion. */
export const SkeletonBlock: React.FC<SkeletonBlockProps> = ({
  width = '100%',
  height = 16,
  radius = 8,
  className = '',
}) => (
  <span
    className={`skel-block ${className}`.trim()}
    style={{ width, height, borderRadius: radius }}
    aria-hidden="true"
  />
);

/** Skeleton khớp cấu trúc thẻ ca trực trọng tâm trên Trang chủ. */
export const AnchorShiftSkeleton: React.FC = () => (
  <section
    className="clinical-anchor skel-container"
    aria-busy="true"
    aria-label="Đang tải ca trực hôm nay"
  >
    <SkeletonBlock width="42%" height={14} radius={999} />
    <SkeletonBlock width="72%" height={28} radius={8} className="skel-mt-12" />
    <SkeletonBlock width="58%" height={16} radius={6} className="skel-mt-10" />
    <div className="skel-row skel-mt-16">
      <SkeletonBlock width={140} height={16} radius={6} />
      <SkeletonBlock width={170} height={16} radius={6} />
    </div>
    <div className="skel-row skel-mt-20">
      <SkeletonBlock width={180} height={48} radius={10} />
      <SkeletonBlock width={130} height={48} radius={10} />
    </div>
  </section>
);

/** Skeleton khớp danh sách thẻ việc làm / ca trực (JobBoardPage, MyShiftsPage). */
export const CardListSkeleton: React.FC<{ count?: number; label?: string }> = ({
  count = 3,
  label = 'Đang tải danh sách...',
}) => (
  <div className="skel-stack" aria-busy="true" aria-label={label}>
    {Array.from({ length: count }).map((_, idx) => (
      <div key={idx} className="ledger-panel skel-card">
        <div className="skel-card-head">
          <div className="skel-card-title-col">
            <div className="skel-row">
              <SkeletonBlock width={86} height={22} radius={999} />
              <SkeletonBlock width={110} height={22} radius={999} />
            </div>
            <SkeletonBlock width="68%" height={22} radius={6} className="skel-mt-10" />
            <SkeletonBlock width="48%" height={15} radius={6} className="skel-mt-8" />
          </div>
          <SkeletonBlock width={118} height={28} radius={8} />
        </div>
        <div className="skel-row skel-mt-16">
          <SkeletonBlock width={130} height={15} radius={6} />
          <SkeletonBlock width={150} height={15} radius={6} />
          <SkeletonBlock width={100} height={15} radius={6} />
        </div>
        <div className="skel-card-foot skel-mt-16">
          <SkeletonBlock width={136} height={44} radius={10} />
          <SkeletonBlock width={120} height={44} radius={10} />
        </div>
      </div>
    ))}
  </div>
);

/** Skeleton khớp 3 thẻ số dư ví trên WalletPage. */
export const WalletBalancesSkeleton: React.FC = () => (
  <div className="skel-wallet-grid" aria-busy="true" aria-label="Đang tải số dư ví">
    {[0, 1, 2].map((idx) => (
      <div key={idx} className="ledger-panel skel-card">
        <SkeletonBlock width="46%" height={14} radius={6} />
        <SkeletonBlock width="66%" height={30} radius={8} className="skel-mt-12" />
        <SkeletonBlock width="78%" height={14} radius={6} className="skel-mt-10" />
      </div>
    ))}
  </div>
);
