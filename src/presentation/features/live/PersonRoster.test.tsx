import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { RosterEntryDto } from '@/adapters/api/contracts';
import { PersonRoster } from './PersonRoster';

function collectButtons(node: ReactNode, out: ReactElement[] = []): ReactElement[] {
  if (!node) return out;
  if (Array.isArray(node)) {
    for (const child of node) collectButtons(child, out);
    return out;
  }
  if (isValidElement(node)) {
    if (node.type === 'button') out.push(node);
    const props = node.props as { children?: ReactNode };
    if (props?.children) collectButtons(props.children, out);
  }
  return out;
}

describe('PersonRoster', () => {
  it('renders nothing when roster is missing or empty', () => {
    expect(renderToStaticMarkup(
      <PersonRoster roster={undefined} selectedTrackId={null} onSelectTrack={vi.fn()} />,
    )).toBe('');
    expect(renderToStaticMarkup(
      <PersonRoster roster={[]} selectedTrackId={null} onSelectTrack={vi.fn()} />,
    )).toBe('');
  });

  it('renders visible, occluded, and collapsed left entries with Vietnamese labels and timestamps', () => {
    const roster: RosterEntryDto[] = [
      { track_id: 'E1', status: 'visible', first_seen_ms: 5_000, last_seen_ms: 25_000 },
      { track_id: 'E2', status: 'occluded', first_seen_ms: 12_000, last_seen_ms: 40_000 },
      { track_id: 'E3', status: 'left', first_seen_ms: 0, last_seen_ms: 65_000 },
      { track_id: 'E4', status: 'left', first_seen_ms: 10_000, last_seen_ms: 70_000 },
    ];
    const html = renderToStaticMarkup(
      <PersonRoster roster={roster} selectedTrackId="E2" onSelectTrack={vi.fn()} />,
    );

    expect(html).toContain('E1');
    expect(html).toContain('Đang thấy');
    expect(html).toContain('có mặt từ 00:05');
    expect(html).not.toContain('thấy lần cuối 00:25');

    expect(html).toContain('E2');
    expect(html).toContain('Tạm khuất');
    expect(html).toContain('có mặt từ 00:12');
    expect(html).toContain('thấy lần cuối 00:40');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('aria-pressed="false"');

    expect(html).toContain('<details class="person-roster-left">');
    expect(html).toContain('<summary>Đã rời khung (2)</summary>');
    expect(html).toContain('thấy lần cuối 01:05');
  });

  it('toggles track filter on row click and clears when clicking the selected row again', () => {
    const roster: RosterEntryDto[] = [
      { track_id: 'E1', status: 'visible', first_seen_ms: 0, last_seen_ms: 5_000 },
      { track_id: 'E2', status: 'occluded', first_seen_ms: 1_000, last_seen_ms: 4_000 },
    ];
    const onSelect = vi.fn();
    const tree = PersonRoster({ roster, selectedTrackId: 'E1', onSelectTrack: onSelect });
    const rowButtons = collectButtons(tree).filter((button) => (
      typeof button.props.className === 'string' && button.props.className.includes('person-roster-row')
    ));

    expect(rowButtons).toHaveLength(2);
    expect(rowButtons[0].props['aria-pressed']).toBe(true);
    expect(rowButtons[1].props['aria-pressed']).toBe(false);

    rowButtons[0].props.onClick();
    expect(onSelect).toHaveBeenLastCalledWith(null);

    rowButtons[1].props.onClick();
    expect(onSelect).toHaveBeenLastCalledWith('E2');
  });
});
