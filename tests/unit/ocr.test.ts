import { describe, expect, it } from 'vitest';

import {
  detectSubjectFromText,
  extractRecognizedTasks,
  normalizeRecognizedHomeworkText,
  toRecognizedTaskInputs,
} from '../../src/domain/ocr';

describe('截图 OCR 文本处理', () => {
  it('清理空白、界面标签和单行科目标题', () => {
    const rawText = `作业内容：
 数 学 
 完 成 口 算 练 习 20 题 
| 

 请 家 长 签 字 。 `;

    expect(normalizeRecognizedHomeworkText(rawText)).toBe(
      '完成口算练习20题\n请家长签字。',
    );
  });

  it('保留句中的科目关键词并规范中文标点间距', () => {
    expect(
      normalizeRecognizedHomeworkText(
        '英语：朗读单词 ， 并背诵课文（ 第一课 ）',
      ),
    ).toBe('英语：朗读单词，并背诵课文（第一课）');
  });

  it('根据文字自动识别语文、数学和英语科目', () => {
    expect(detectSubjectFromText('语文作业\n背诵课文')).toBe('chinese');
    expect(detectSubjectFromText('数学\n完成口算练习')).toBe('math');
    expect(detectSubjectFromText('English homework 英语朗读')).toBe('english');
    expect(detectSubjectFromText('阅读二十分钟')).toBeNull();
  });

  it('出现多个科目时采用最先出现的科目', () => {
    expect(detectSubjectFromText('数学口算\n然后完成英语朗读')).toBe('math');
    expect(detectSubjectFromText('英语朗读\n再完成数学口算')).toBe('english');
  });

  it('只包含标题和杂点时返回空文本', () => {
    expect(normalizeRecognizedHomeworkText('作业内容：\n数学\n|\n')).toBe('');
  });

  it('按换行、编号和科目标题拆分多条作业', () => {
    const items = extractRecognizedTasks(`数学
1. 完成口算练习
2、订正错题
英语：朗读单词
• 背诵课文`);

    expect(items).toEqual([
      { subject: 'math', content: '完成口算练习' },
      { subject: 'math', content: '订正错题' },
      { subject: 'english', content: '朗读单词' },
      { subject: 'english', content: '背诵课文' },
    ]);
  });

  it('没有识别到科目时保留空科目并回退到当前选择', () => {
    const items = extractRecognizedTasks('完成口算\n整理书包');

    expect(items).toEqual([
      { subject: null, content: '完成口算' },
      { subject: null, content: '整理书包' },
    ]);
    expect(toRecognizedTaskInputs(items, 'math', 'high')).toEqual([
      { subject: 'math', content: '完成口算', priority: 'high' },
      { subject: 'math', content: '整理书包', priority: 'high' },
    ]);
  });
});

