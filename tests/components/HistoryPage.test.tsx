import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import App from '../../src/app/App';
import { createFixedDateService } from '../helpers/fixedDateService';
import { cleanupTestDatabases, createTestRepository } from '../helpers/testDatabase';

const fixedDate = new Date(2026, 11, 29, 18, 30, 0);
const fixedDateService = createFixedDateService(fixedDate);

afterEach(async () => {
  await cleanupTestDatabases();
});

describe('历史记录页面', () => {
  it('按日期倒序显示完成数量，并可进入单日详情', async () => {
    const user = userEvent.setup();
    const { repository } = createTestRepository({ now: () => new Date(fixedDate) });

    const todayTask = await repository.add('2026-12-29', {
      subject: 'math',
      content: '完成口算',
    });
    await repository.add('2026-12-29', {
      subject: 'chinese',
      content: '背诵课文',
    });
    await repository.setCompleted(todayTask.id, true);

    const yesterdayDone = await repository.add('2026-12-28', {
      subject: 'english',
      content: '朗读英语单词',
    });
    await repository.add('2026-12-28', {
      subject: 'other',
      content: '整理书包',
    });
    await repository.setCompleted(yesterdayDone.id, true);

    const olderTask = await repository.add('2026-12-27', {
      subject: 'chinese',
      content: '背诵古诗',
    });
    await repository.setCompleted(olderTask.id, true);

    window.history.replaceState(null, '', '#/history');
    render(<App repository={repository} dateService={fixedDateService} />);

    expect(
      await screen.findByRole('heading', { name: '历史记录' }),
    ).toBeInTheDocument();
    const dayLinks = await screen.findAllByRole('link', {
      name: /查看 .* 的记录/,
    });

    expect(dayLinks.map((link) => link.getAttribute('href'))).toEqual([
      '#/history/2026-12-29',
      '#/history/2026-12-28',
      '#/history/2026-12-27',
    ]);
    expect(dayLinks[0]).toHaveTextContent('1 / 2 项完成');
    expect(dayLinks[0]).toHaveTextContent('今天');
    expect(dayLinks[1]).toHaveTextContent('昨天');
    expect(dayLinks[2]).toHaveTextContent('全部完成');

    await user.click(dayLinks[1]);

    expect(
      await screen.findByRole('heading', { name: '12月28日 · 星期一' }),
    ).toBeInTheDocument();
    const completedTask = (await screen.findByText('朗读英语单词')).closest('li');
    const incompleteTask = (await screen.findByText('整理书包')).closest('li');

    expect(completedTask).not.toBeNull();
    expect(incompleteTask).not.toBeNull();
    expect(within(completedTask as HTMLElement).getByText('已完成')).toBeInTheDocument();
    expect(
      within(completedTask as HTMLElement).getByText('完成于 18:30'),
    ).toBeInTheDocument();
    expect(within(incompleteTask as HTMLElement).getByText('未完成')).toBeInTheDocument();
    expect(
      within(incompleteTask as HTMLElement).getByText('没有完成记录'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: '返回历史记录' }));
    expect(
      await screen.findByRole('heading', { name: '历史记录' }),
    ).toBeInTheDocument();
  });

  it('没有历史数据时给出明确空状态', async () => {
    const { repository } = createTestRepository();
    window.history.replaceState(null, '', '#/history');
    render(<App repository={repository} dateService={fixedDateService} />);

    expect(
      await screen.findByRole('heading', { name: '历史记录' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('还没有历史记录')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /去整理今天的作业/ }),
    ).toHaveAttribute('href', '#/');
  });

  it('单日详情区分待订正和已订正作业', async () => {
    const { repository } = createTestRepository({ now: () => new Date(fixedDate) });
    const pendingRevision = await repository.add('2026-12-29', {
      subject: 'math',
      content: '等待订正的口算',
    });
    const corrected = await repository.add('2026-12-29', {
      subject: 'chinese',
      content: '已经订正的课文',
    });
    await repository.setCompleted(pendingRevision.id, true);
    await repository.requestRevision(pendingRevision.id);
    await repository.setCompleted(corrected.id, true);
    await repository.requestRevision(corrected.id);
    await repository.setCompleted(corrected.id, true);

    window.history.replaceState(null, '', '#/history/2026-12-29');
    render(<App repository={repository} dateService={fixedDateService} />);

    await screen.findByRole('heading', { name: '12月29日 · 星期二' });
    const pendingItem = (await screen.findByText('等待订正的口算')).closest('li');
    const correctedItem = screen.getByText('已经订正的课文').closest('li');

    expect(within(pendingItem as HTMLElement).getByText('待订正')).toBeInTheDocument();
    expect(
      within(pendingItem as HTMLElement).getByText('待订正后重新打卡'),
    ).toBeInTheDocument();
    expect(within(correctedItem as HTMLElement).getByText('已订正')).toBeInTheDocument();
    expect(
      within(correctedItem as HTMLElement).getByText('订正完成于 18:30'),
    ).toBeInTheDocument();
  });
});

