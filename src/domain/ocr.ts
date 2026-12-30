import type { Priority, Subject, TaskInput } from './task';

const NOISE_ONLY_LINES = new Set([
  '作业',
  '作业内容',
  '今日作业',
  '家庭作业',
  '课后作业',
]);

const SUBJECT_ONLY_LINES = new Set([
  '语文',
  '语文作业',
  '数学',
  '数学作业',
  '英语',
  '英语作业',
  '英文',
]);

const SUBJECT_LABEL_PATTERN = /^(语文|数学|英语|英文)(?:作业)?\s*[:：]\s*(.+)$/;
const SUBJECT_HEADING_PATTERN = /^(语文|数学|英语|英文)(?:作业)?\s*[:：]?$/;
const TASK_PREFIX_PATTERN = /^(?:\d+[.、)）]|[①-⑳]|[•·*-])\s*/;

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

export function normalizeRecognizedHomeworkText(
  rawText: string,
  options: { keepSubjectHeadings?: boolean } = {},
): string {
  return rawText
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(normalizeLine)
    .filter((line) => {
      const lineKey = line.replace(/[:：]$/, '');
      if (
        !line ||
        NOISE_ONLY_LINES.has(lineKey) ||
        (!options.keepSubjectHeadings && SUBJECT_ONLY_LINES.has(lineKey))
      ) {
        return false;
      }

      return !/^[|_\-—–·.。~`]+$/.test(line);
    })
    .join('\n');
}

function subjectFromLabel(label: string): Subject {
  if (label === '语文') {
    return 'chinese';
  }

  if (label === '数学') {
    return 'math';
  }

  return 'english';
}

export interface RecognizedTaskItem {
  subject: Subject | null;
  content: string;
}

export function extractRecognizedTasks(
  rawText: string,
  defaultSubject: Subject | null = null,
): RecognizedTaskItem[] {
  const structuredText = normalizeRecognizedHomeworkText(rawText, {
    keepSubjectHeadings: true,
  });
  const tasks: RecognizedTaskItem[] = [];
  let currentSubject = defaultSubject;

  for (const line of structuredText.split('\n')) {
    const headingMatch = SUBJECT_HEADING_PATTERN.exec(line);
    if (headingMatch) {
      currentSubject = subjectFromLabel(headingMatch[1]);
      continue;
    }

    const labeledMatch = SUBJECT_LABEL_PATTERN.exec(line);
    let subject = currentSubject;
    let content = line;

    if (labeledMatch) {
      subject = subjectFromLabel(labeledMatch[1]);
      currentSubject = subject;
      content = labeledMatch[2].trim();
    }

    content = content.replace(TASK_PREFIX_PATTERN, '').trim();

    if (content) {
      tasks.push({ subject, content });
    }
  }

  return tasks;
}

export function toRecognizedTaskInputs(
  items: readonly RecognizedTaskItem[],
  fallbackSubject: Subject,
  priority: Priority,
): TaskInput[] {
  return items.map((item) => ({
    subject: item.subject ?? fallbackSubject,
    content: item.content,
    priority,
  }));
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

