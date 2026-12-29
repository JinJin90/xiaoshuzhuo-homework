import { expect, test } from '@playwright/test';

test('桌面首屏紧凑展示头部与当天作业列表', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('progress-count')).toBeVisible();

  for (let index = 1; index <= 6; index += 1) {
    const content = `完成第${index}项作业`;
    await page.getByLabel('作业内容').fill(content);
    await page.getByRole('button', { name: '添加作业' }).click();
    await expect(
      page.getByRole('button', { name: `完成打卡：${content}` }),
    ).toBeVisible();
  }

  await page.evaluate(() => window.scrollTo(0, 0));

  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();

  const headerBox = await page.locator('header').first().boundingBox();
  const heroBox = await page
    .locator('section[aria-labelledby="today-title"]')
    .boundingBox();
  expect(headerBox?.y).toBeGreaterThanOrEqual(0);
  expect(headerBox?.height).toBeLessThanOrEqual(68);
  expect(heroBox?.height).toBeLessThanOrEqual(200);

  const taskItems = page.locator('section[aria-labelledby="task-list-title"] li');
  await expect(taskItems).toHaveCount(6);

  for (let index = 0; index < 6; index += 1) {
    const itemBox = await taskItems.nth(index).boundingBox();
    expect(itemBox?.height).toBeLessThanOrEqual(78);
  }

  const lastItemBox = await taskItems.last().boundingBox();
  expect(lastItemBox).not.toBeNull();
  expect((lastItemBox?.y ?? 0) + (lastItemBox?.height ?? 0)).toBeLessThan(
    (viewport?.height ?? 0) - 80,
  );
});

