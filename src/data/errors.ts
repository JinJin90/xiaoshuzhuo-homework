import { TaskNotFoundError } from './taskRepository';

export function getStorageErrorMessage(error: unknown): string {
  if (error instanceof TaskNotFoundError) {
    return '这项作业已经不存在，请关闭后查看最新清单。';
  }

  return '没有保存成功，请检查浏览器是否允许本地存储，然后再试一次。';
}

export function getReadErrorMessage(error: unknown): string {
  if (error instanceof TaskNotFoundError) {
    return getStorageErrorMessage(error);
  }

  return '暂时无法读取本地作业，请检查浏览器存储权限后重试。';
}

