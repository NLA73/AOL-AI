import type { SupabaseClient } from "@supabase/supabase-js";
import {
  BadRequestError,
  mapSupabaseError,
  NotFoundError,
} from "../../lib/errors.js";
import type { TodoTaskItem } from "../../types/domain.js";
import {
  TASK_SELECT_COLUMNS,
  toTodoTaskItem,
  type TaskRow,
} from "./tasks.mapper.js";
import {
  computeEndTime,
  timeToMinutes,
  type CreateTaskInput,
  type ListTasksQuery,
  type PatchTaskInput,
  type PutTaskInput,
} from "./tasks.schemas.js";

function getTodayIsoUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function listTasks(
  userClient: SupabaseClient,
  userId: string,
  query: ListTasksQuery,
): Promise<TodoTaskItem[]> {
  let req = userClient
    .from("tasks")
    .select(TASK_SELECT_COLUMNS)
    .eq("user_id", userId);

  const today = query.todayIso ?? getTodayIsoUtc();

  if (query.filter === "done") {
    req = req.eq("done", true);
  } else if (query.filter === "today") {
    req = req.eq("done", false).eq("date", today);
  } else if (query.filter === "upcoming") {
    req = req.eq("done", false).gt("date", today);
  } else if (query.filter === "overdue") {
    req = req.eq("done", false).lt("date", today);
  }

  if (query.date) {
    req = req.eq("date", query.date);
  }

  if (query.done !== undefined) {
    req = req.eq("done", query.done);
  }

  const ascending = query.sort !== "desc";
  req = req
    .order("date", { ascending })
    .order("start_time", { ascending })
    .order("title", { ascending: true });

  const { data, error } = await req.returns<TaskRow[]>();
  if (error) {
    throw mapSupabaseError(error, "Failed to list tasks");
  }

  let items = (data ?? []).map(toTodoTaskItem);

  if (query.search) {
    const q = query.search.toLowerCase();
    items = items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.date.toLowerCase().includes(q) ||
        item.startTime.toLowerCase().includes(q) ||
        item.endTime.toLowerCase().includes(q) ||
        (item.description ?? "").toLowerCase().includes(q),
    );
  }

  return items;
}

export async function getTaskById(
  userClient: SupabaseClient,
  userId: string,
  taskId: string,
): Promise<TodoTaskItem> {
  const { data, error } = await userClient
    .from("tasks")
    .select(TASK_SELECT_COLUMNS)
    .eq("id", taskId)
    .eq("user_id", userId)
    .maybeSingle<TaskRow>();

  if (error) {
    throw mapSupabaseError(error, "Failed to load task");
  }
  if (!data) {
    throw new NotFoundError("Task not found");
  }
  return toTodoTaskItem(data);
}

export async function createTask(
  userClient: SupabaseClient,
  userId: string,
  input: CreateTaskInput,
): Promise<TodoTaskItem> {
  const endTime =
    input.endTime ?? computeEndTime(input.startTime, input.focusMinutes);

  const rowToInsert: Record<string, unknown> = {
    user_id: userId,
    title: input.title,
    description: input.description ?? null,
    date: input.date,
    start_time: input.startTime,
    end_time: endTime,
    focus_minutes: input.focusMinutes,
    break_minutes: input.breakMinutes,
    notify_when_distracted: input.notifyWhenDistracted,
    done: input.done,
    cover_image: input.coverImage ?? null,
  };

  if (input.id) {
    rowToInsert.id = input.id;
  }

  const { data, error } = await userClient
    .from("tasks")
    .insert(rowToInsert)
    .select(TASK_SELECT_COLUMNS)
    .single<TaskRow>();

  if (error || !data) {
    throw mapSupabaseError(error, "Failed to create task");
  }

  return toTodoTaskItem(data);
}

export async function replaceTask(
  userClient: SupabaseClient,
  userId: string,
  taskId: string,
  input: PutTaskInput,
): Promise<TodoTaskItem> {
  const { data, error } = await userClient
    .from("tasks")
    .update({
      title: input.title,
      description: input.description ?? null,
      date: input.date,
      start_time: input.startTime,
      end_time: input.endTime,
      focus_minutes: input.focusMinutes,
      break_minutes: input.breakMinutes,
      notify_when_distracted: input.notifyWhenDistracted,
      done: input.done,
      cover_image: input.coverImage ?? null,
    })
    .eq("id", taskId)
    .eq("user_id", userId)
    .select(TASK_SELECT_COLUMNS)
    .maybeSingle<TaskRow>();

  if (error) {
    throw mapSupabaseError(error, "Failed to update task");
  }
  if (!data) {
    throw new NotFoundError("Task not found");
  }

  return toTodoTaskItem(data);
}

export async function patchTask(
  userClient: SupabaseClient,
  userId: string,
  taskId: string,
  patch: PatchTaskInput,
): Promise<TodoTaskItem> {
  const existing = await getTaskById(userClient, userId, taskId);

  const nextStart = patch.startTime ?? existing.startTime;
  const nextFocus = patch.focusMinutes ?? existing.focusMinutes;
  const nextEnd =
    patch.endTime ??
    (patch.startTime !== undefined || patch.focusMinutes !== undefined
      ? computeEndTime(nextStart, nextFocus)
      : existing.endTime);

  if (timeToMinutes(nextEnd) <= timeToMinutes(nextStart)) {
    throw new BadRequestError(
      "endTime must be later than startTime",
      "VALIDATION_ERROR",
      [{ path: "endTime", message: "endTime must be later than startTime" }],
    );
  }

  const updatePayload: Record<string, unknown> = {
    start_time: nextStart,
    end_time: nextEnd,
    focus_minutes: nextFocus,
  };

  if (patch.title !== undefined) updatePayload.title = patch.title;
  if (patch.date !== undefined) updatePayload.date = patch.date;
  if (patch.breakMinutes !== undefined)
    updatePayload.break_minutes = patch.breakMinutes;
  if (patch.notifyWhenDistracted !== undefined)
    updatePayload.notify_when_distracted = patch.notifyWhenDistracted;
  if (patch.done !== undefined) updatePayload.done = patch.done;
  if (patch.description !== undefined)
    updatePayload.description = patch.description;
  if (patch.coverImage !== undefined)
    updatePayload.cover_image = patch.coverImage;

  const { data, error } = await userClient
    .from("tasks")
    .update(updatePayload)
    .eq("id", taskId)
    .eq("user_id", userId)
    .select(TASK_SELECT_COLUMNS)
    .maybeSingle<TaskRow>();

  if (error) {
    throw mapSupabaseError(error, "Failed to patch task");
  }
  if (!data) {
    throw new NotFoundError("Task not found");
  }

  return toTodoTaskItem(data);
}

export async function deleteTask(
  userClient: SupabaseClient,
  userId: string,
  taskId: string,
): Promise<void> {
  const { data, error } = await userClient
    .from("tasks")
    .delete()
    .eq("id", taskId)
    .eq("user_id", userId)
    .select("id")
    .maybeSingle<{ id: string }>();

  if (error) {
    throw mapSupabaseError(error, "Failed to delete task");
  }
  if (!data) {
    throw new NotFoundError("Task not found");
  }
}
