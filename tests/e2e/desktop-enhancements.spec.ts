import { expect, test, type Page } from '@playwright/test';

async function addTask(page: Page, content: string, priority = '普通') {
  if (priority !== '普通') {
    const priorityRadio = page.getByRole('radio', { name: priority });
    await priorityRadio.locator('..').click();
    await expect(priorityRadio).toBeChecked();
  }

  await page.getByLabel('作业内容').fill(content);
  await page.getByRole('button', { name: '添加作业' }).click();
  await expect(
    page.getByRole('button', { name: `完成打卡：${content}` }),
  ).toBeVisible();
}

test('添加区域可左右收起并扩大列表，优先级会影响默认显示顺序', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('progress-count')).toBeVisible();

  await addTask(page, '普通作业');
  await addTask(page, '优先作业', '优先');

  const completeButtons = page.getByRole('button', { name: /^完成打卡：/ });
  await expect(completeButtons.nth(0)).toHaveAttribute(
    'aria-label',
    '完成打卡：优先作业',
  );
  await expect(completeButtons.nth(1)).toHaveAttribute(
    'aria-label',
    '完成打卡：普通作业',
  );
  await expect(
    page.locator('li', { hasText: '优先作业' }).getByText('优先', { exact: true }),
  ).toBeVisible();

  const taskList = page.locator('section[aria-labelledby="task-list-title"]');
  const expandedListWidth = (await taskList.boundingBox())?.width ?? 0;
  const collapseButton = page.getByRole('button', { name: '收起' });
  await expect(collapseButton).toHaveText('');
  await collapseButton.click();
  await expect(page.getByLabel('作业内容')).toHaveCount(0);
  const expandButton = page.getByRole('button', { name: '展开' });
  await expect(expandButton).toHaveAttribute('aria-expanded', 'false');
  await expect(expandButton).toHaveText('');
  await expect
    .poll(async () => (await taskList.boundingBox())?.width ?? 0)
    .toBeGreaterThan(expandedListWidth + 80);
  await expandButton.click();
  await expect(page.getByLabel('作业内容')).toBeVisible();
});

test('鼠标拖动作业卡片后可持久化新顺序', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('progress-count')).toBeVisible();
  await addTask(page, '第一项');
  await addTask(page, '第二项');
  await addTask(page, '第三项');

  const dragHandle = page.getByRole('button', { name: '调整顺序：第一项' });
  const targetItem = page.locator('li', { hasText: '第三项' });
  const handleBox = await dragHandle.boundingBox();
  const targetBox = await targetItem.boundingBox();
  expect(handleBox).not.toBeNull();
  expect(targetBox).not.toBeNull();

  await page.mouse.move(
    (handleBox?.x ?? 0) + (handleBox?.width ?? 0) / 2,
    (handleBox?.y ?? 0) + (handleBox?.height ?? 0) / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    (targetBox?.x ?? 0) + (targetBox?.width ?? 0) / 2,
    (targetBox?.y ?? 0) + (targetBox?.height ?? 0) * 0.72,
    { steps: 8 },
  );
  await page.mouse.up();

  const assertOrder = async () => {
    const completeButtons = page.getByRole('button', { name: /^完成打卡：/ });
    await expect(completeButtons.nth(0)).toHaveAttribute(
      'aria-label',
      '完成打卡：第二项',
    );
    await expect(completeButtons.nth(1)).toHaveAttribute(
      'aria-label',
      '完成打卡：第三项',
    );
    await expect(completeButtons.nth(2)).toHaveAttribute(
      'aria-label',
      '完成打卡：第一项',
    );
  };

  await assertOrder();
  await page.reload();
  await expect(page.getByTestId('progress-count')).toBeVisible();
  await assertOrder();
});

test('已完成作业可标记待订正，并在订正完成后恢复进度', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('progress-count')).toBeVisible();
  await addTask(page, '完成口算');

  await page.getByRole('button', { name: '完成打卡：完成口算' }).click();
  await expect(
    page.getByRole('button', { name: '撤销打卡：完成口算' }),
  ).toBeVisible();
  await page.getByRole('button', { name: '需要订正' }).click();

  const dialog = page.getByRole('dialog', { name: '标记为需要订正？' });
  await expect(dialog).toContainText('今日进度会暂时减少 1 项');
  await dialog.getByRole('button', { name: '标记待订正' }).click();

  await expect(
    page.getByRole('button', { name: '完成订正：完成口算' }),
  ).toBeVisible();
  await expect(page.getByText('请订正后再次打卡')).toBeVisible();
  await expect(page.getByTestId('progress-count')).toContainText('0 / 1 项');

  await page.getByRole('button', { name: '完成订正：完成口算' }).click();
  await expect(
    page.getByRole('button', { name: '撤销打卡：完成口算' }),
  ).toBeVisible();
  await expect(page.getByText(/订正完成于 \d{2}:\d{2}/)).toBeVisible();
  await expect(page.getByTestId('progress-count')).toContainText('1 / 1 项');
});

