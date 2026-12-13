import type { TodoTaskItem } from "../../types/domain.js";

export interface TaskRow {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  date: string;
  start_time: string;
  end_time: string;
  focus_minutes: number;
  break_minutes: number;
  notify_when_distracted: boolean;
  done: boolean;
  cover_image: string | null;
  created_at?: string;
  updated_at?: string;
}

export const TASK_SELECT_COLUMNS =
  "id, user_id, title, description, date, start_time, end_time, focus_minutes, break_minutes, notify_when_distracted, done, cover_image";

export function toTodoTaskItem(row: TaskRow): TodoTaskItem {
  const item: TodoTaskItem = {
    id: row.id,
    title: row.title,
    date: row.date,
    startTime: row.start_time,
    endTime: row.end_time,
    focusMinutes: row.focus_minutes,
    breakMinutes: row.break_minutes,
    notifyWhenDistracted: row.notify_when_distracted,
    done: Boolean(row.done),
  };

  if (row.description !== null && row.description !== undefined) {
    item.description = row.description;
  }
  if (row.cover_image !== null && row.cover_image !== undefined) {
    item.coverImage = row.cover_image;
  }

  return item;
}
