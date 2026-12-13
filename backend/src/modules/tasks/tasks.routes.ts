import { Router, type RequestHandler } from "express";
import { UnauthorizedError } from "../../lib/errors.js";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../middleware/validate.js";
import {
  createTaskSchema,
  listTasksQuerySchema,
  patchTaskSchema,
  putTaskSchema,
  taskIdParamSchema,
  type CreateTaskInput,
  type ListTasksQuery,
  type PatchTaskInput,
  type PutTaskInput,
} from "./tasks.schemas.js";
import {
  createTask,
  deleteTask,
  getTaskById,
  listTasks,
  patchTask,
  replaceTask,
} from "./tasks.service.js";

export function createTasksRouter(requireAuth: RequestHandler): Router {
  const router = Router();
  router.use(requireAuth);

  router.get("/", validateQuery(listTasksQuerySchema), async (req, res, next) => {
    try {
      if (!req.user || !req.supabase) throw new UnauthorizedError();
      const tasks = await listTasks(
        req.supabase,
        req.user.id,
        res.locals.query as ListTasksQuery,
      );
      res.status(200).json(tasks);
    } catch (err) {
      next(err);
    }
  });

  router.get(
    "/:id",
    validateParams(taskIdParamSchema),
    async (req, res, next) => {
      try {
        if (!req.user || !req.supabase) throw new UnauthorizedError();
        const { id } = res.locals.params as { id: string };
        const task = await getTaskById(req.supabase, req.user.id, id);
        res.status(200).json(task);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post("/", validateBody(createTaskSchema), async (req, res, next) => {
    try {
      if (!req.user || !req.supabase) throw new UnauthorizedError();
      const created = await createTask(
        req.supabase,
        req.user.id,
        req.body as CreateTaskInput,
      );
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  router.put(
    "/:id",
    validateParams(taskIdParamSchema),
    validateBody(putTaskSchema),
    async (req, res, next) => {
      try {
        if (!req.user || !req.supabase) throw new UnauthorizedError();
        const { id } = res.locals.params as { id: string };
        const updated = await replaceTask(
          req.supabase,
          req.user.id,
          id,
          req.body as PutTaskInput,
        );
        res.status(200).json(updated);
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    "/:id",
    validateParams(taskIdParamSchema),
    validateBody(patchTaskSchema),
    async (req, res, next) => {
      try {
        if (!req.user || !req.supabase) throw new UnauthorizedError();
        const { id } = res.locals.params as { id: string };
        const updated = await patchTask(
          req.supabase,
          req.user.id,
          id,
          req.body as PatchTaskInput,
        );
        res.status(200).json(updated);
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    "/:id",
    validateParams(taskIdParamSchema),
    async (req, res, next) => {
      try {
        if (!req.user || !req.supabase) throw new UnauthorizedError();
        const { id } = res.locals.params as { id: string };
        await deleteTask(req.supabase, req.user.id, id);
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
