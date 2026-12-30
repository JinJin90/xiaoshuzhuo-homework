import { expect, test } from '@playwright/test';

test('断网时可从作业截图识别多条作业并确认批量添加', async ({ page, context }) => {
  const capturePage = await context.newPage();
  await capturePage.setViewportSize({ width: 900, height: 420 });
  await capturePage.setContent(`
    <!doctype html>
    <html lang="zh-CN">
      <head>
        <meta charset="utf-8" />
        <style>
          html, body { margin: 0; background: #fff; }
          .sheet {
            box-sizing: border-box;
            width: 900px;
            height: 420px;
            padding: 54px 72px;
            color: #111;
            background: #fff;
            font-family: "PingFang SC", "Microsoft YaHei", sans-serif;
          }
          .subject { margin: 0 0 30px; font-size: 54px; font-weight: 700; }
          .task { margin: 0 0 22px; font-size: 48px; font-weight: 600; }
        </style>
      </head>
      <body>
        <main class="sheet">
          <p class="subject">数学</p>
          <p class="task">完成口算练习</p>
          <p class="task">订正错题</p>
        </main>
      </body>
    </html>
  `);
  const screenshotBuffer = await capturePage.screenshot({ type: 'png' });
  await capturePage.close();

  await page.goto('/');
  await expect(page.getByTestId('progress-count')).toBeVisible();
  await expect(page.getByRole('button', { name: '截图识别' })).toBeVisible();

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

  await page.getByLabel('选择作业截图').setInputFiles({
    name: 'homework.png',
    mimeType: 'image/png',
    buffer: screenshotBuffer,
  });

  await expect(page.getByRole('progressbar', { name: '截图文字识别进度' })).toBeVisible();
  const confirmDialog = page.getByRole('dialog', { name: '识别到 2 条作业' });
  await expect(confirmDialog).toBeVisible({
    timeout: 30_000,
  });
  await expect(confirmDialog).toContainText('完成口算练习');
  await expect(confirmDialog).toContainText('订正错题');
  await confirmDialog.getByRole('button', { name: '添加 2 条作业' }).click();

  await expect(
    page.getByRole('button', { name: '完成打卡：完成口算练习' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: '完成打卡：订正错题' }),
  ).toBeVisible();
  await expect(page.getByTestId('progress-count')).toContainText('0 / 2 项');
  await context.setOffline(false);
});

