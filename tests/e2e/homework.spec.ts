import { expect, test, type Page } from '@playwright/test';

interface SeedKeys {
  today: string;
  yesterday: string;
  older: string;
}

async function openToday(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '今天的学习清单' })).toBeVisible();
  await expect(page.getByTestId('progress-count')).toBeVisible();
  await expect(page.getByText('正在整理今天的作业…')).toHaveCount(0);
}

async function expectNoHorizontalOverflow(page: Page) {
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(hasOverflow, '页面不应出现横向溢出').toBe(false);
}

async function seedHistory(page: Page) {
  const keys = await page.evaluate<SeedKeys>(() => {
    const makeKey = (daysAgo: number) => {
      const date = new Date();
      date.setHours(12, 0, 0, 0);
      date.setDate(date.getDate() - daysAgo);
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    return {
      today: makeKey(0),
      yesterday: makeKey(1),
      older: makeKey(2),
    };
  });

  await page.evaluate(async (dateKeys) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('homework-checkin');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    const makeTask = (
      id: string,
      dateKey: string,
      content: string,
      completed: boolean,
      hour: number,
      position: number,
    ) => {
      const timestamp = new Date(2026, 11, 1, hour, 0, 0).toISOString();
      return {
        id,
        dateKey,
        subject: 'math',
        content,
        priority: 'medium',
        position,
        completed,
        completedAt: completed ? timestamp : null,
        needsRevision: false,
        revisionCount: 0,
        revisionRequestedAt: null,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
    };

    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction('tasks', 'readwrite');
      const store = transaction.objectStore('tasks');
      store.put(
        makeTask('e2e-today-1', dateKeys.today, '今天的口算', false, 8, 0),
      );
      store.put(
        makeTask('e2e-today-2', dateKeys.today, '今天的阅读', false, 9, 1),
      );
      store.put(
        makeTask(
          'e2e-yesterday-1',
          dateKeys.yesterday,
          '昨天的朗读',
          true,
          10,
          0,
        ),
      );
      store.put(
        makeTask(
          'e2e-yesterday-2',
          dateKeys.yesterday,
          '昨天的整理',
          false,
          11,
          1,
        ),
      );
      store.put(
        makeTask(
          'e2e-older-1',
          dateKeys.older,
          '前天的古诗',
          true,
          12,
          0,
        ),
      );
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });

    database.close();
  }, keys);

  return keys;
}

test('今日作业、打卡、持久化和历史回顾在完整流程中正常', async ({ page }) => {
  await openToday(page);
  await expect(page.getByText('今天还没有作业')).toBeVisible();
  await expect(page.getByTestId('progress-count')).toContainText('0 / 0 项');
  const ocrButton = page.getByRole('button', { name: '截图识别' });
  await expect(ocrButton).toBeVisible();
  const ocrButtonBox = await ocrButton.boundingBox();
  expect(ocrButtonBox?.width).toBeGreaterThanOrEqual(44);
  expect(ocrButtonBox?.height).toBeGreaterThanOrEqual(44);

  await page.getByRole('radio', { name: '数学' }).locator('..').click();
  await expect(page.getByRole('radio', { name: '数学' })).toBeChecked();
  await page.getByLabel('作业内容').fill('完成口算练习');
  await page.getByRole('button', { name: '添加作业' }).click();

  const firstCheckButton = page.getByRole('button', {
    name: '完成打卡：完成口算练习',
  });
  await expect(firstCheckButton).toBeVisible();
  const checkBox = await firstCheckButton.boundingBox();
  expect(checkBox?.width).toBeGreaterThanOrEqual(44);
  expect(checkBox?.height).toBeGreaterThanOrEqual(44);

  await page.getByRole('radio', { name: '语文' }).locator('..').click();
  await expect(page.getByRole('radio', { name: '语文' })).toBeChecked();
  await page.getByLabel('作业内容').fill('背诵课文');
  await page.getByRole('button', { name: '添加作业' }).click();
  await expect(
    page.getByRole('button', { name: '完成打卡：背诵课文' }),
  ).toBeVisible();
  await expect(page.getByTestId('progress-count')).toContainText('0 / 2 项');

  await page.getByRole('button', { name: '修改：完成口算练习' }).click();
  const editDialog = page.getByRole('dialog', { name: '修改作业' });
  await editDialog.getByLabel('作业内容').fill('完成口算并检查');
  await editDialog.getByRole('radio', { name: '英语' }).locator('..').click();
  await expect(editDialog.getByRole('radio', { name: '英语' })).toBeChecked();
  await editDialog.getByRole('button', { name: '保存修改' }).click();
  await expect(
    page.getByRole('button', { name: '完成打卡：完成口算并检查' }),
  ).toBeVisible();
  await expect(
    page.locator('li', { hasText: '完成口算并检查' }).getByText('英语'),
  ).toBeVisible();

  await page
    .getByRole('button', { name: '完成打卡：完成口算并检查' })
    .click();
  await expect(
    page.getByRole('button', { name: '撤销打卡：完成口算并检查' }),
  ).toBeVisible();
  await expect(page.getByText(/完成于 \d{2}:\d{2}/)).toBeVisible();
  await expect(page.getByTestId('progress-count')).toContainText('1 / 2 项');

  await page
    .getByRole('button', { name: '撤销打卡：完成口算并检查' })
    .click();
  await expect(
    page.getByRole('button', { name: '完成打卡：完成口算并检查' }),
  ).toBeVisible();
  await expect(page.getByTestId('progress-count')).toContainText('0 / 2 项');

  await page
    .getByRole('button', { name: '完成打卡：完成口算并检查' })
    .click();
  await page.getByRole('button', { name: '完成打卡：背诵课文' }).click();
  await expect(
    page.getByText('今天的作业全部完成，太棒了！'),
  ).toBeVisible();
  await expect(page.getByTestId('progress-count')).toContainText('2 / 2 项');
  await expect(
    page.getByRole('progressbar', { name: '今日作业完成进度' }),
  ).toHaveAttribute('aria-valuenow', '100');

  await page.reload();
  await expect(page.getByRole('heading', { name: '今天的学习清单' })).toBeVisible();
  await expect(page.getByTestId('progress-count')).toContainText('2 / 2 项');
  await expect(
    page.getByText('今天的作业全部完成，太棒了！'),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: '撤销打卡：完成口算并检查' }),
  ).toBeVisible();

  await page
    .getByRole('navigation', { name: '主要导航' })
    .getByRole('link', { name: '历史记录' })
    .click();
  await expect(page.getByRole('heading', { name: '历史记录' })).toBeVisible();
  const historyHeaderMetrics = await page
    .locator('section[aria-labelledby="history-title"]')
    .evaluate((section) => {
      const paragraphs = section.querySelectorAll('p');
      const countElement = Array.from(section.children).find((child) =>
        child.textContent?.includes('已记录'),
      );

      return {
        title: Number.parseFloat(
          getComputedStyle(section.querySelector('h1') as HTMLElement).fontSize,
        ),
        kicker: Number.parseFloat(
          getComputedStyle(paragraphs[0]).fontSize,
        ),
        subtitle: Number.parseFloat(
          getComputedStyle(paragraphs[1]).fontSize,
        ),
        count: Number.parseFloat(
          getComputedStyle(countElement as HTMLElement).fontSize,
        ),
      };
    });
  expect(historyHeaderMetrics.title).toBeLessThanOrEqual(27);
  expect(historyHeaderMetrics.kicker).toBeLessThanOrEqual(11);
  expect(historyHeaderMetrics.subtitle).toBeLessThanOrEqual(13);
  expect(historyHeaderMetrics.count).toBeLessThanOrEqual(11);
  const todayRecord = page.getByRole('link', { name: /查看 今天 的记录/ });
  await expect(todayRecord).toContainText('2 / 2 项完成');
  await expect(todayRecord).toContainText('全部完成');

  await todayRecord.click();
  await expect(page.locator('#history-detail-title')).toBeVisible();
  await expect(page.getByText('完成口算并检查')).toBeVisible();
  await expect(page.getByText('背诵课文')).toBeVisible();
  await expect(page.getByText('已完成', { exact: true })).toHaveCount(2);

  await expectNoHorizontalOverflow(page);
  await page
    .getByRole('navigation', { name: '主要导航' })
    .getByRole('link', { name: '今日作业' })
    .click();
  await expect(page.getByTestId('progress-count')).toContainText('2 / 2 项');
  await expectNoHorizontalOverflow(page);
});

test('历史记录按日期倒序展示并可打开单日详情', async ({ page }) => {
  await openToday(page);
  const dateKeys = await seedHistory(page);

  await page.goto('/#/history');
  await expect(page.getByRole('heading', { name: '历史记录' })).toBeVisible();

  const dayLinks = page.locator('a[href^="#/history/"]');
  await expect(dayLinks).toHaveCount(3);
  await expect(dayLinks.nth(0)).toHaveAttribute(
    'href',
    `#/history/${dateKeys.today}`,
  );
  await expect(dayLinks.nth(1)).toHaveAttribute(
    'href',
    `#/history/${dateKeys.yesterday}`,
  );
  await expect(dayLinks.nth(2)).toHaveAttribute(
    'href',
    `#/history/${dateKeys.older}`,
  );
  await expect(dayLinks.nth(0)).toContainText('0 / 2 项完成');
  await expect(dayLinks.nth(1)).toContainText('1 / 2 项完成');
  await expect(dayLinks.nth(2)).toContainText('1 / 1 项完成');

  await dayLinks.nth(1).click();
  await expect(page.locator('#history-detail-title')).toBeVisible();
  await expect(page.getByText('昨天的朗读')).toBeVisible();
  await expect(page.getByText('昨天的整理')).toBeVisible();
  await expect(page.getByText('未完成', { exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test('首次加载后可离线打开、继续添加与打卡', async ({ page, context }) => {
  await openToday(page);

  await page.getByLabel('作业内容').fill('联网时添加的作业');
  await page.getByRole('button', { name: '添加作业' }).click();
  await page
    .getByRole('button', { name: '完成打卡：联网时添加的作业' })
    .click();
  await expect(
    page.getByRole('button', { name: '撤销打卡：联网时添加的作业' }),
  ).toBeVisible();

  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });

  if (!(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))) {
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), {
        timeout: 10_000,
      })
      .toBe(true);
  }

  await context.setOffline(true);
  const offlineResponse = await page.reload({ waitUntil: 'domcontentloaded' });
  expect(offlineResponse).not.toBeNull();
  await expect(page.getByRole('heading', { name: '今天的学习清单' })).toBeVisible();
  await expect(page.getByTestId('progress-count')).toContainText('1 / 1 项');
  await expect(
    page.getByRole('button', { name: '撤销打卡：联网时添加的作业' }),
  ).toBeVisible();

  await page.getByLabel('作业内容').fill('离线新增作业');
  await page.getByRole('button', { name: '添加作业' }).click();
  await expect(
    page.getByRole('button', { name: '完成打卡：离线新增作业' }),
  ).toBeVisible();
  await page.getByRole('button', { name: '完成打卡：离线新增作业' }).click();
  await expect(
    page.getByRole('button', { name: '撤销打卡：离线新增作业' }),
  ).toBeVisible();
  await expect(
    page.getByText('今天的作业全部完成，太棒了！'),
  ).toBeVisible();

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('progress-count')).toContainText('2 / 2 项');
  await expect(page.getByText('离线新增作业')).toBeVisible();

  await context.setOffline(false);
});

