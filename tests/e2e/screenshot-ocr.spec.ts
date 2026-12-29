import { expect, test } from '@playwright/test';

test('断网时仍可通过作业截图在本地识别文字并自动选择科目', async ({ page, context }) => {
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
          .task { margin: 0; font-size: 48px; font-weight: 600; }
        </style>
      </head>
      <body>
        <main class="sheet">
          <p class="subject">数学</p>
          <p class="task">完成口算练习</p>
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
  await expect(page.getByLabel('作业内容')).toHaveValue(/完成口算练习/, {
    timeout: 30_000,
  });
  await expect(page.getByRole('radio', { name: '数学' })).toBeChecked();
  await expect(page.getByText(/截图内容已填入作业内容，科目已切换为数学/)).toBeVisible();
  await context.setOffline(false);
});

