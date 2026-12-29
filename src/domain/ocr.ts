import type { Subject } from './task';

const NOISE_ONLY_LINES = new Set([
  '作业',
  '作业内容',
  '今日作业',
  '家庭作业',
  '课后作业',
  '语文',
  '语文作业',
  '数学',
  '数学作业',
  '英语',
  '英语作业',
  '英文',
]);

const SUBJECT_PATTERNS: Array<{ subject: Subject; pattern: RegExp }> = [
  { subject: 'chinese', pattern: /语文/ },
  { subject: 'math', pattern: /数学/ },
  { subject: 'english', pattern: /英语|英文|english/i },
];

function removeChineseSpacing(value: string): string {
  let normalized = value;
  let previous = '';

  while (normalized !== previous) {
    previous = normalized;
    normalized = normalized.replace(
      /([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g,
      '$1',
    );
    normalized = normalized
      .replace(/([\u3400-\u9fff])\s+(?=\d)/g, '$1')
      .replace(/(\d)\s+(?=[\u3400-\u9fff])/g, '$1');
  }

  return normalized;
}

function normalizeLine(line: string): string {
  let normalized = line
    .replace(/\u3000/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
    .replace(/^[•·▪◦]\s*/, '• ');

  normalized = removeChineseSpacing(normalized);
  normalized = normalized
    .replace(/\s+([，。！？；：、])/g, '$1')
    .replace(/([，。！？；：、])\s+/g, '$1')
    .replace(/([（【])\s+/g, '$1')
    .replace(/\s+([）】])/g, '$1');

  return normalized.trim();
}

export function normalizeRecognizedHomeworkText(rawText: string): string {
  return rawText
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(normalizeLine)
    .filter((line) => {
      if (!line || NOISE_ONLY_LINES.has(line.replace(/[:：]$/, ''))) {
        return false;
      }

      return !/^[|_\-—–·.。~`]+$/.test(line);
    })
    .join('\n');
}

export function detectSubjectFromText(text: string): Subject | null {
  let detected: { subject: Subject; index: number } | null = null;

  for (const { subject, pattern } of SUBJECT_PATTERNS) {
    const index = text.search(pattern);

    if (index >= 0 && (detected === null || index < detected.index)) {
      detected = { subject, index };
    }
  }

  return detected?.subject ?? null;
}

