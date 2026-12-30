import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import App from '../../src/app/App';
import type { TaskRepository } from '../../src/data/taskRepository';
import { createFixedDateService } from '../helpers/fixedDateService';
import { cleanupTestDatabases, createTestRepository } from '../helpers/testDatabase';

const fixedDate = new Date(2026, 11, 29, 18, 30, 0);
const fixedDateService = createFixedDateService(fixedDate);

afterEach(async () => {
  await cleanupTestDatabases();
});

async function renderToday(repository: TaskRepository) {
  render(<App repository={repository} dateService={fixedDateService} />);
  await screen.findByTestId('progress-count');
}

describe('今日作业增强交互', () => {
  it('左侧添加区域可以收起再展开，并保留已输入内容', async () => {
    const user = userEvent.setup();
    const { repository } = createTestRepository();
    await renderToday(repository);

    await user.type(screen.getByLabelText('作业内容'), '先读课文');
    await user.click(screen.getByRole('button', { name: '收起' }));

    expect(screen.queryByLabelText('作业内容')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '展开' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );

    await user.click(screen.getByRole('button', { name: '展开' }));
    expect(screen.getByLabelText('作业内容')).toHaveValue('先读课文');
  });

  it('优先作业会插入普通作业之前并显示优先级标签', async () => {
    const user = userEvent.setup();
    const { repository } = createTestRepository();
    await renderToday(repository);

    await user.type(screen.getByLabelText('作业内容'), '普通作业');
    await user.click(screen.getByRole('button', { name: '添加作业' }));
    await screen.findByRole('button', { name: '完成打卡：普通作业' });

    await user.click(screen.getByRole('radio', { name: '优先' }));
    await user.type(screen.getByLabelText('作业内容'), '优先作业');
    await user.click(screen.getByRole('button', { name: '添加作业' }));
    await screen.findByRole('button', { name: '完成打卡：优先作业' });

    const taskButtons = screen
      .getAllByRole('button', { name: /^完成打卡：/ })
      .map((button) => button.getAttribute('aria-label'));
    expect(taskButtons).toEqual([
      '完成打卡：优先作业',
      '完成打卡：普通作业',
    ]);
    expect(
      within(
        screen
          .getByRole('button', { name: '完成打卡：优先作业' })
          .closest('li') as HTMLElement,
      ).getByText('优先'),
    ).toBeInTheDocument();
  });

  it('完成打卡后可标记待订正，订正完成后恢复进度并保留订正提示', async () => {
    const user = userEvent.setup();
    const { repository } = createTestRepository({ now: () => new Date(fixedDate) });
    const task = await repository.add('2026-12-29', {
      subject: 'math',
      content: '完成口算',
    });
    await repository.setCompleted(task.id, true);
    await renderToday(repository);

    expect(screen.getByText('完成于 18:30')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '需要订正' }));

    const confirmDialog = screen.getByRole('dialog', { name: '标记为需要订正？' });
    expect(confirmDialog).toHaveTextContent('今日进度会暂时减少 1 项');
    await user.click(
      within(confirmDialog).getByRole('button', { name: '标记待订正' }),
    );

    expect(
      await screen.findByRole('button', { name: '完成订正：完成口算' }),
    ).toBeInTheDocument();
    expect(screen.getByText('请订正后再次打卡')).toBeInTheDocument();
    expect(screen.getByTestId('progress-count')).toHaveTextContent('0 / 1 项');

    await user.click(screen.getByRole('button', { name: '完成订正：完成口算' }));

    expect(
      await screen.findByRole('button', { name: '撤销打卡：完成口算' }),
    ).toBeInTheDocument();
    expect(screen.getByText('订正完成于 18:30')).toBeInTheDocument();
    expect(screen.getByTestId('progress-count')).toHaveTextContent('1 / 1 项');
  });

  it('拖动把手支持键盘上下调整顺序并持久化', async () => {
    const user = userEvent.setup();
    const { repository } = createTestRepository();
    await repository.add('2026-12-29', {
      subject: 'math',
      content: '第一项',
    });
    await repository.add('2026-12-29', {
      subject: 'math',
      content: '第二项',
    });
    await repository.add('2026-12-29', {
      subject: 'math',
      content: '第三项',
    });
    await renderToday(repository);

    const firstHandle = screen.getByRole('button', {
      name: '调整顺序：第一项',
    });
    firstHandle.focus();
    await user.keyboard('{ArrowDown}');

    await waitFor(() => {
      expect(
        screen
          .getAllByRole('button', { name: /^完成打卡：/ })
          .map((button) => button.getAttribute('aria-label')),
      ).toEqual([
        '完成打卡：第二项',
        '完成打卡：第一项',
        '完成打卡：第三项',
      ]);
    });
    await waitFor(async () => {
      expect(
        (await repository.getByDate('2026-12-29')).map((task) => task.content),
      ).toEqual(['第二项', '第一项', '第三项']);
    });
  });
});

