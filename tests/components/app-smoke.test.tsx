import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import App from '../../src/app/App';
import { cleanupTestDatabases, createTestRepository } from '../helpers/testDatabase';
import { createFixedDateService } from '../helpers/fixedDateService';

afterEach(async () => {
  await cleanupTestDatabases();
});

describe('应用骨架', () => {
  it('可以正常渲染标题，并在页脚保留本地保存说明', async () => {
    const { repository } = createTestRepository();
    const dateService = createFixedDateService(new Date(2026, 11, 29, 10, 0));

    render(<App repository={repository} dateService={dateService} />);

    expect(
      await screen.findByRole('heading', { name: '今天的学习清单' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('数据仅保存在当前浏览器'),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/作业与打卡记录只保存在这台设备的当前浏览器中/)).toBeInTheDocument();
  });
});

