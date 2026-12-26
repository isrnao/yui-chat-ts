import { render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import TopPage from './TopPage';
import { RightColumn } from './components/RightColumn';

// Supabase 未設定のときは useRoomCounts が即座に空オブジェクトで解決するが、
// 念のため fetch 呼び出しをモックして確実に空を返すようにする。
vi.mock('./api/roomCountsApi', () => ({
  fetchRoomCountsResult: vi
    .fn()
    .mockResolvedValue({ kind: 'ready', counts: {}, failedRooms: [], asOf: 1 }),
}));

describe('<TopPage />', () => {
  it('renders the legacy top page with internal chat room links', async () => {
    render(<TopPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'お気楽チャット' })).toBeInTheDocument();
    expect(screen.getByText('注目のチャット ピックアップ')).toBeInTheDocument();

    const superbeginner = screen.getAllByRole('link', { name: '超初心者チャット' })[0];
    expect(superbeginner).toHaveAttribute('href', '/chat/superbeginner/');
    expect(superbeginner).not.toHaveAttribute('target');
    expect(superbeginner).not.toHaveAttribute('rel');

    // 非同期の state 更新 (useRoomCounts) を flush する
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'お気楽チャット' })).toBeInTheDocument();
    });
  });

  it('最新情報を部屋の一覧より前に出し、ツーショットチャットの再開を知らせる', async () => {
    render(<TopPage />);

    const heading = screen.getByRole('heading', { level: 2, name: 'チャットの最新情報' });
    const roomList = screen.getByRole('heading', { level: 2, name: 'チャット' });
    expect(heading.compareDocumentPosition(roomList)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    const [latest] = within(heading.closest('section')!).getAllByRole('listitem');
    expect(latest).toHaveTextContent(
      '２ショットチャットが復活しました。１：１のチャットです。up！'
    );
    expect(within(latest!).getByRole('link', { name: '２ショットチャット' })).toHaveAttribute(
      'href',
      '/chat/2shot/'
    );

    // 非同期の state 更新 (useRoomCounts) を flush する
    await waitFor(() => expect(screen.getAllByText('0人').length).toBeGreaterThan(0));
  });

  it('maps every left-column room to its internal route', async () => {
    render(<TopPage />);

    const cases: Array<[string, string]> = [
      ['初めましてチャット', '/chat/hajime/'],
      ['みんなのチャット', '/chat/ofall/'],
      ['夢と希望のチャット', '/chat/yume/'],
      ['小学生チャット', '/chat/elementary/'],
      ['関東チャット', '/chat/area_kantoh/'],
      ['バトルチャット', '/chat/battle/'],
      ['初めてチャット', '/chat/hajime-old/'],
    ];

    for (const [name, expectedHref] of cases) {
      // 同名リンクがタブナビ (#pickup-*) に存在する場合があるため、
      // /chat/ で始まる href を持つものに絞り込む。
      const link = screen
        .getAllByRole('link', { name })
        .find((el) => el.getAttribute('href')?.startsWith('/chat/'));
      expect(link, `internal link not found for "${name}"`).toBeDefined();
      expect(link).toHaveAttribute('href', expectedHref);
      expect(link).not.toHaveAttribute('target');
      expect(link).not.toHaveAttribute('rel');
    }

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'お気楽チャット' })).toBeInTheDocument();
    });
  });

  it('keeps web.archive.org out of the rendered output', async () => {
    const { container } = render(<TopPage />);
    expect(container.innerHTML).not.toContain('web.archive.org');

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'お気楽チャット' })).toBeInTheDocument();
    });
  });

  it('keeps the right column single-width on mobile and full-width only on md layout', () => {
    const { container } = render(<RightColumn />);

    const rightColumn = container.querySelector('aside');
    expect(rightColumn).toBeTruthy();
    expect(rightColumn?.className).toContain('md:col-span-2');
    expect(rightColumn?.className).toContain('lg:col-span-1');
    expect(rightColumn?.className).not.toContain('max-lg:col-span-2');
  });
});

it('取得失敗を0人へ変換せず、明示retryの成功で0人を表示する', async () => {
  const { fetchRoomCountsResult } = await import('./api/roomCountsApi');
  const { getListableRoomIds } = await import('@features/chat/rooms');
  vi.mocked(fetchRoomCountsResult)
    .mockResolvedValueOnce({
      kind: 'failed',
      counts: {},
      failedRooms: [...getListableRoomIds()],
    })
    .mockResolvedValueOnce({ kind: 'ready', counts: {}, failedRooms: [], asOf: 1 });
  render(<TopPage />);
  const retry = await screen.findByRole('button', { name: '再試行' });
  expect(screen.getAllByTitle('人数は未取得です').length).toBeGreaterThan(0);
  const { fireEvent } = await import('@testing-library/react');
  fireEvent.click(retry);
  await waitFor(() => expect(screen.getAllByText('0人').length).toBeGreaterThan(0));
});
