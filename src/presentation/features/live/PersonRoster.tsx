import { RotateCcw, Users } from 'lucide-react';
import type { RosterEntryDto } from '@/adapters/api/contracts';
import { Card, Pill } from '@/presentation/components';
import { formatMinuteSecond, partitionRoster, rosterStatusBadge } from './reviewLabels';

export interface PersonRosterProps {
  roster?: readonly RosterEntryDto[] | null;
  selectedTrackId: string | null;
  onSelectTrack: (trackId: string | null) => void;
}

export function PersonRoster({ roster, selectedTrackId, onSelectTrack }: PersonRosterProps) {
  if (!roster || roster.length === 0) return null;

  const { active, left } = partitionRoster(roster);

  const renderRow = (entry: RosterEntryDto) => {
    const badge = rosterStatusBadge(entry.status);
    const isSelected = selectedTrackId === entry.track_id;
    const toggle = () => onSelectTrack(isSelected ? null : entry.track_id);

    return (
      <button
        key={entry.track_id}
        type="button"
        className={`person-roster-row ${isSelected ? 'is-selected' : ''}`}
        aria-pressed={isSelected}
        onClick={toggle}
      >
        <span className="person-roster-id">{entry.track_id}</span>
        <Pill tone={badge.tone}>{badge.label}</Pill>
        <span className="person-roster-times">
          có mặt từ {formatMinuteSecond(entry.first_seen_ms)}
          {entry.status !== 'visible' ? ` · thấy lần cuối ${formatMinuteSecond(entry.last_seen_ms)}` : ''}
        </span>
      </button>
    );
  };

  return (
    <Card className="person-roster-card">
      <div className="person-roster-head">
        <div className="person-roster-title">
          <Users size={16} aria-hidden="true" />
          <strong>Danh sách người ({roster.length})</strong>
        </div>
        {selectedTrackId ? (
          <button
            type="button"
            className="inline-retry-btn"
            onClick={() => onSelectTrack(null)}
          >
            <RotateCcw size={13} aria-hidden="true" /> Bỏ lọc {selectedTrackId}
          </button>
        ) : (
          <small className="muted">Chọn một người để lọc</small>
        )}
      </div>

      {active.length > 0 ? (
        <div className="person-roster-list" role="group" aria-label="Người đang theo dõi">
          {active.map(renderRow)}
        </div>
      ) : (
        <small className="muted">Hiện không có ai trong khung hình.</small>
      )}

      {left.length > 0 ? (
        <details className="person-roster-left">
          <summary>Đã rời khung ({left.length})</summary>
          <div className="person-roster-list" role="group" aria-label="Người đã rời khung">
            {left.map(renderRow)}
          </div>
        </details>
      ) : null}
    </Card>
  );
}
