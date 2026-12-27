import { expect, test, type Locator, type Page } from '@playwright/test';

/** 折り返せないと横に広がる値（区切りのない英数字の名前と URL） */
const LONG_NAME = 'W'.repeat(30);
const LONG_URL = `https://example.com/${'a'.repeat(80)}`;
const AT = Date.UTC(2026, 11, 27, 6, 6, 0);

const lobby = Array.from({ length: 12 }, (_, index) => ({
  room_id: String(index + 1).padStart(2, '0'),
  status: 'empty',
  sex: null as string | null,
  name: null as string | null,
  profile: null as string | null,
}));
lobby[0] = { room_id: '01', status: 'waiting', sex: 'F', name: 'はなこ', profile: 'はじめまして' };
lobby[1] = { ...lobby[1], status: 'full' };
lobby[2] = { room_id: '03', status: 'waiting', sex: 'M', name: LONG_NAME, profile: LONG_URL };

const room = {
  roomId: '04',
  seat: 0,
  me: { name: LONG_NAME, sex: 'M' },
  idleSeconds: 0,
  lines: [
    { at: AT, kind: 'message', mine: true, name: LONG_NAME, text: LONG_URL },
    { at: AT, kind: 'notice', code: 'N1', params: { name: LONG_NAME, sex: 'M' } },
  ],
};

async function openLobby(page: Page) {
  await page.route('https://native-fixture.invalid/**', (route) => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers });
    const json = route.request().url().includes('two_shot_lobby')
      ? lobby
      : { ok: true, screen: 'room', room };
    return route.fulfill({ headers, json });
  });
  await page.goto('/chat/2shot/');
  await expect(page.getByRole('cell', { name: '待機中' })).toHaveCount(2);
}

async function enterRoom(page: Page) {
  await page.getByRole('textbox', { name: 'ハンドルネーム' }).fill(LONG_NAME);
  await page.getByRole('combobox', { name: '部屋' }).selectOption('04');
  await page.getByRole('button', { name: '入室' }).click();
  await expect(page.getByText('無発言監視タイマ')).toBeVisible();
}

/**
 * 横にスクロールできる要素（ページ全体・枠・上下のペイン）の、はみ出した幅。スクロールバーが幅を取る環境
 * （Linux の Chromium）では、App.css の scrollbar-gutter の分だけ <html> の中身が狭くなり、差が負になる
 */
const horizontalOverflow = (page: Page) =>
  page.evaluate(() =>
    [document.documentElement, ...document.querySelectorAll('.two-shot-scope, .ts-pane')].map(
      (element) => Math.max(0, element.scrollWidth - element.clientWidth)
    )
  );

const NARROW = [
  { width: 320, height: 568 },
  { width: 390, height: 664 },
  { width: 600, height: 800 },
  { width: 601, height: 800 },
  { width: 768, height: 1024 },
  { width: 844, height: 340 },
  { width: 945, height: 800 },
];

for (const screen of ['lobby', 'room'] as const) {
  test(`two-shot ${screen} does not scroll sideways on narrow screens`, async ({ page }) => {
    await openLobby(page);
    if (screen === 'room') await enterRoom(page);
    for (const size of NARROW) {
      await page.setViewportSize(size);
      await expect
        .poll(() => horizontalOverflow(page), { message: `${size.width}x${size.height}` })
        .toEqual([0, 0, 0, 0]);
    }
  });
}

test('two-shot lobby stacks each room on phones and keeps the table roles', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await openLobby(page);
  const rows = page.getByRole('table').getByRole('row');
  await expect(rows).toHaveCount(13);

  // 待機中の部屋は 3 段、空室は部屋名と状態の 1 段だけ
  const waiting = rows.nth(1);
  const [roomBox, nameBox, profileBox] = await Promise.all(
    ['チャットルーム01', 'はなこ', 'はじめまして'].map((name) =>
      waiting.getByRole('cell', { name }).boundingBox()
    )
  );
  expect(nameBox!.y).toBeGreaterThan(roomBox!.y);
  expect(profileBox!.y).toBeGreaterThan(nameBox!.y);
  await expect(rows.nth(4).getByRole('cell')).toHaveCount(2);
});

test('two-shot room shows the whole form on phones and moves the border from there', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await openLobby(page);
  await enterRoom(page);
  const form = page.getByRole('region', { name: '入力画面' });
  const separator = page.getByRole('separator', { name: 'フレームの境界' });
  for (const name of ['発言', '相手を退室'])
    await expect(form.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  await expect(form.getByRole('radio', { name: '自動(30秒)' })).toBeInViewport({ ratio: 1 });

  // 動かす前の値は、割合（20%）ではなく実際の高さ。矢印キーは、そこから画面の 1%（約 6px）だけ動かす
  const height = () => form.evaluate((element: HTMLElement) => element.offsetHeight);
  const now = async () => Number(await separator.getAttribute('aria-valuenow'));
  const before = { height: await height(), now: await now() };
  expect(before.now).toBeGreaterThan(20);
  await separator.press('ArrowDown');
  await expect.poll(async () => (await height()) - before.height).toBeGreaterThan(0);
  expect((await height()) - before.height).toBeLessThan(12);
  expect((await now()) - before.now).toBeLessThanOrEqual(1);
});

test.describe('touch screens', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 664 } });

  test('two-shot buttons are as tall as the fields beside them', async ({ page }) => {
    const box = async (locator: Locator) => (await locator.boundingBox())!;
    await openLobby(page);
    const entry = page.getByRole('region', { name: '入室フォーム' });
    const [name, select, enter, profile] = await Promise.all([
      box(entry.getByRole('textbox', { name: 'ハンドルネーム' })),
      box(entry.getByRole('combobox', { name: '部屋' })),
      box(entry.getByRole('button', { name: '入室' })),
      box(entry.getByRole('textbox', { name: '待機用プロフィール' })),
    ]);
    for (const control of [name, select, enter, profile]) expect(control.height).toBe(44);
    expect(Math.abs(select.y - enter.y)).toBeLessThanOrEqual(1);
    // 折り返した行どうしがくっつかない
    expect(enter.y - (name.y + name.height)).toBeGreaterThanOrEqual(8);

    await enterRoom(page);
    const form = page.getByRole('region', { name: '入力画面' });
    const [text, say] = await Promise.all([
      box(form.getByRole('textbox')),
      box(form.getByRole('button', { name: '発言' })),
    ]);
    expect(text.height).toBe(say.height);
    expect(text.y).toBe(say.y);
  });
});

test('two-shot keeps the original layout on wide screens', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openLobby(page);
  const form = page.getByRole('region', { name: '入室フォーム' });
  expect(await form.evaluate((element: HTMLElement) => element.offsetHeight)).toBe(245);
  await expect(page.getByRole('columnheader', { name: 'プロフィール' })).toBeInViewport();
  await enterRoom(page);
  await expect(page.getByRole('separator', { name: 'フレームの境界' })).toHaveAttribute(
    'aria-valuenow',
    '20'
  );
});
