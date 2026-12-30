import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import App from '../../src/app/App';
import type { TaskRepository } from '../../src/data/taskRepository';
import type { Task, TaskDraft } from '../../src/domain/task';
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

describe('今日作业页面', () => {
  it('没有作业时显示空状态和零进度', async () => {
    const { repository } = createTestRepository();
    await renderToday(repository);

    expect(screen.getByText('今天还没有作业')).toBeInTheDocument();
    expect(screen.getByTestId('progress-count')).toHaveTextContent('0 / 0 项');
    expect(
      screen.getByRole('progressbar', { name: '今日作业完成进度' }),
    ).toHaveAttribute('aria-valuenow', '0');
  });

  it('家长可以在一页内添加、修改和删除作业', async () => {
    const user = userEvent.setup();
    const { repository } = createTestRepository();
    await renderToday(repository);

    await user.type(screen.getByLabelText('作业内容'), '完成口算练习');
    await user.click(screen.getByRole('button', { name: '添加作业' }));

    expect(
      await screen.findByRole('button', { name: '完成打卡：完成口算练习' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('progress-count')).toHaveTextContent('0 / 1 项');

    await user.click(screen.getByRole('button', { name: '修改：完成口算练习' }));
    const dialog = screen.getByRole('dialog', { name: '修改作业' });
    const contentField = within(dialog).getByLabelText('作业内容');
    await user.clear(contentField);
    await user.type(contentField, '朗读英语单词');
    await user.click(within(dialog).getByRole('radio', { name: '英语' }));
    await user.click(within(dialog).getByRole('button', { name: '保存修改' }));

    const editedButton = await screen.findByRole('button', {
      name: '完成打卡：朗读英语单词',
    });
    expect(screen.queryByRole('dialog', { name: '修改作业' })).not.toBeInTheDocument();
    expect(within(editedButton.closest('li') as HTMLElement).getByText('英语')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '删除：朗读英语单词' }));
    const confirmDialog = screen.getByRole('dialog', { name: '删除这项作业？' });
    await user.click(within(confirmDialog).getByRole('button', { name: '确认删除' }));

    expect(await screen.findByText('今天还没有作业')).toBeInTheDocument();
    expect(screen.getByTestId('progress-count')).toHaveTextContent('0 / 0 项');
  });

  it('孩子点击一次完成打卡，再点击一次即可撤销并清空时间', async () => {
    const user = userEvent.setup();
    const { repository } = createTestRepository({ now: () => new Date(fixedDate) });
    await repository.add('2026-12-29', { subject: 'math', content: '完成口算' });
    await repository.add('2026-12-29', { subject: 'chinese', content: '背诵课文' });
    await renderToday(repository);

    await user.click(
      await screen.findByRole('button', { name: '完成打卡：完成口算' }),
    );

    expect(
      await screen.findByRole('button', { name: '撤销打卡：完成口算' }),
    ).toBeInTheDocument();
    expect(screen.getByText('完成于 18:30')).toBeInTheDocument();
    expect(screen.getByTestId('progress-count')).toHaveTextContent('1 / 2 项');

    await user.click(screen.getByRole('button', { name: '撤销打卡：完成口算' }));

    expect(
      await screen.findByRole('button', { name: '完成打卡：完成口算' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('完成于 18:30')).not.toBeInTheDocument();
    expect(screen.getByTestId('progress-count')).toHaveTextContent('0 / 2 项');
  });

  it('全部完成后显示鼓励语和 100% 进度', async () => {
    const user = userEvent.setup();
    const { repository } = createTestRepository();
    const first = await repository.add('2026-12-29', {
      subject: 'math',
      content: '完成口算',
    });
    await repository.add('2026-12-29', {
      subject: 'chinese',
      content: '背诵课文',
    });
    await repository.setCompleted(first.id, true);
    await renderToday(repository);

    expect(screen.getByTestId('progress-count')).toHaveTextContent('1 / 2 项');
    await user.click(
      await screen.findByRole('button', { name: '完成打卡：背诵课文' }),
    );

    expect(
      await screen.findByText('今天的作业全部完成，太棒了！'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('progress-count')).toHaveTextContent('2 / 2 项');
    expect(
      screen.getByRole('progressbar', { name: '今日作业完成进度' }),
    ).toHaveAttribute('aria-valuenow', '100');
  });

  it('保存失败时显示错误并保留输入，重试成功后才显示任务', async () => {
    const user = userEvent.setup();
    const { repository: delegate } = createTestRepository();
    let shouldFail = true;
    const flakyRepository: TaskRepository = {
      getByDate: (dateKey) => delegate.getByDate(dateKey),
      getDateKeys: () => delegate.getDateKeys(),
      getDaySummary: (dateKey) => delegate.getDaySummary(dateKey),
      setCompleted: (id, completed) => delegate.setCompleted(id, completed),
      requestRevision: (id) => delegate.requestRevision(id),
      reorder: (dateKey, orderedIds) => delegate.reorder(dateKey, orderedIds),
      update: (id, draft) => delegate.update(id, draft),
      remove: (id) => delegate.remove(id),
      addMany: async (dateKey: string, drafts: readonly TaskDraft[]) => {
        if (shouldFail) {
          shouldFail = false;
          throw new Error('QuotaExceededError');
        }
        return delegate.addMany(dateKey, drafts);
      },
      add: async (dateKey: string, draft: TaskDraft) => {
        if (shouldFail) {
          shouldFail = false;
          throw new Error('QuotaExceededError');
        }
        return delegate.add(dateKey, draft);
      },
    };
    await renderToday(flakyRepository);

    await user.type(screen.getByLabelText('作业内容'), '完成口算练习');
    await user.click(screen.getByRole('button', { name: '添加作业' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('没有保存成功');
    expect(screen.getByLabelText('作业内容')).toHaveValue('完成口算练习');
    expect(
      screen.queryByRole('button', { name: '完成打卡：完成口算练习' }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '重试' }));

    expect(
      await screen.findByRole('button', { name: '完成打卡：完成口算练习' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('作业内容')).toHaveValue('');
    expect(screen.getByTestId('progress-count')).toHaveTextContent('0 / 1 项');
  });

  it('读取失败时显示错误状态，并可通过重试恢复', async () => {
    const user = userEvent.setup();
    const { repository: delegate } = createTestRepository();
    let shouldFail = true;
    const flakyRepository: TaskRepository = {
      add: (dateKey, draft) => delegate.add(dateKey, draft),
      addMany: (dateKey, drafts) => delegate.addMany(dateKey, drafts),
      update: (id, draft) => delegate.update(id, draft),
      remove: (id) => delegate.remove(id),
      setCompleted: (id, completed) => delegate.setCompleted(id, completed),
      requestRevision: (id) => delegate.requestRevision(id),
      reorder: (dateKey, orderedIds) => delegate.reorder(dateKey, orderedIds),
      getDateKeys: () => delegate.getDateKeys(),
      getDaySummary: (dateKey) => delegate.getDaySummary(dateKey),
      getByDate: async (dateKey: string): Promise<Task[]> => {
        if (shouldFail) {
          shouldFail = false;
          throw new Error('DatabaseClosedError');
        }
        return delegate.getByDate(dateKey);
      },
    };

    render(<App repository={flakyRepository} dateService={fixedDateService} />);

    expect(await screen.findByText(/暂时无法读取本地作业/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '重新读取' }));

    expect(await screen.findByText('今天还没有作业')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: '今天的学习清单' }),
    ).toBeInTheDocument();
  });
});

