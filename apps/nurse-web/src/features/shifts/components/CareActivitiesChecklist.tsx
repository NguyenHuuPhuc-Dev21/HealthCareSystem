import React, { useState } from 'react';
import { formatClock } from '../../../lib/formatters';
import { CheckSquare, Clock } from 'lucide-react';
import { CareActivityItem } from '../shift.types';
import { toggleCareActivity } from '../shift.api';

interface CareActivitiesChecklistProps {
  bookingId: string;
  activities: CareActivityItem[];
  onActivityToggled: (activityId: string, completed: boolean) => void;
}

export const CareActivitiesChecklist: React.FC<CareActivitiesChecklistProps> = ({
  bookingId,
  activities,
  onActivityToggled,
}) => {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const completedCount = activities.filter((a) => a.completed).length;
  const progressPercent = Math.round((completedCount / (activities.length || 1)) * 100);

  const handleToggle = async (activity: CareActivityItem) => {
    const previousCompleted = activity.completed;
    const nextCompleted = !previousCompleted;
    setErrorMsg(null);
    setPendingId(activity.id);
    onActivityToggled(activity.id, nextCompleted);

    try {
      const res = await toggleCareActivity({
        bookingId,
        activityId: activity.id,
        completed: nextCompleted,
      });
      if (!res.success) {
        onActivityToggled(activity.id, previousCompleted);
        setErrorMsg('Không thể lưu trạng thái đầu việc lên hệ thống. Vui lòng thử lại.');
      }
    } catch {
      onActivityToggled(activity.id, previousCompleted);
      setErrorMsg('Lỗi kết nối mạng khi cập nhật đầu việc. Thay đổi đã được hoàn tác.');
    } finally {
      setPendingId(null);
    }
  };

  return (
    <div className="card" style={{ padding: '20px 22px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h3 style={{ margin: 0, fontSize: 'var(--text-title)', color: 'var(--navy)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckSquare size={20} color="var(--teal)" />
          Kế hoạch chăm sóc &amp; Đầu việc ({completedCount}/{activities.length})
        </h3>
        <span style={{ fontSize: 'var(--text-caption)', fontWeight: 700, color: 'var(--teal)' }}>
          {progressPercent}% hoàn thành
        </span>
      </div>

      {errorMsg && (
        <div role="alert" className="alert-error" style={{ marginTop: 0, marginBottom: 12, fontSize: 'var(--text-body)' }}>
          {errorMsg}
        </div>
      )}

      {/* Progress bar */}
      <div style={{ width: '100%', height: 6, background: 'var(--border-hairline)', borderRadius: 99, marginBottom: 16, overflow: 'hidden' }}>
        <div
          style={{
            width: `${progressPercent}%`,
            height: '100%',
            background: 'var(--teal)',
            transition: 'width 0.3s ease',
          }}
        />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {activities.map((item) => (
          <label
            key={item.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '10px 14px',
              borderRadius: 10,
              backgroundColor: item.completed ? 'var(--success-soft)' : 'var(--surface-subtle)',
              border: `1px solid ${item.completed ? 'var(--success-border)' : 'var(--line)'}`,
              cursor: pendingId === item.id ? 'wait' : 'pointer',
              opacity: pendingId === item.id ? 0.75 : 1,
              transition: 'background-color 0.15s ease',
            }}
          >
            <input
              type="checkbox"
              checked={item.completed}
              disabled={pendingId === item.id}
              onChange={() => handleToggle(item)}
              style={{ width: 18, height: 18, accentColor: 'var(--teal)', cursor: 'pointer' }}
            />
            <div style={{ flex: 1 }}>
              <div
                style={{
                  fontSize: 'var(--text-body)',
                  fontWeight: 600,
                  color: item.completed ? 'var(--success)' : 'var(--navy)',
                  textDecoration: item.completed ? 'line-through' : 'none',
                }}
              >
                {item.title}
                {item.mandatory && (
                  <span style={{ color: 'var(--red)', marginLeft: 4, fontWeight: 700 }}>*</span>
                )}
              </div>
              <div style={{ fontSize: 'var(--text-caption)', color: 'var(--slate)', display: 'flex', gap: 8, marginTop: 2 }}>
                <span className="chip" style={{ fontSize: 'var(--text-caption)', padding: '1px 6px' }}>
                  {item.category}
                </span>
                {item.completed && item.completedAt && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: 'var(--success)' }}>
                    <Clock size={12} /> Đã làm lúc {formatClock(item.completedAt)}
                  </span>
                )}
              </div>
            </div>
          </label>
        ))}
      </div>
    </div>
  );
};
