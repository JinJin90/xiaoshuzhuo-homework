import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import App from '../../src/app/App';

describe('应用骨架', () => {
  it('可以正常渲染应用标题', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: '小书桌' })).toBeInTheDocument();
  });
});
