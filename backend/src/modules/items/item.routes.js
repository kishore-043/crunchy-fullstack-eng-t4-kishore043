import { Router } from "express";
import { z } from "zod";
import { Item } from "./item.model.js";
import { validate } from "../../middleware/validation.js";
import { AppError } from "../../utils/AppError.js";
import { env } from "../../config/env.js";

const router = Router();

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const createItemSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    status: z.enum(["open", "in-progress", "done"]).optional(),
  })
  .strict();

const updateItemSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    status: z.enum(["open", "in-progress", "done"]).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, "Update body cannot be empty");

const idParamSchema = z.object({
  id: z.string().regex(objectIdRegex, "Invalid item ID"),
});

router.get("/", async (req, res, next) => {
  try {
    const items = await Item.find().sort({ createdAt: -1 }).lean();
    res.status(200).json({
      success: true,
      count: items.length,
      data: items,
    });
  } catch (err) {
    next(err);
  }
});

router.post("/", validate({ body: createItemSchema }), async (req, res, next) => {
  try {
    const item = await Item.create({
      ...req.body,
      environmentTag: env.APP_ENV,
    });
    res.status(201).json({
      success: true,
      data: item,
    });
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/:id",
  validate({ params: idParamSchema, body: updateItemSchema }),
  async (req, res, next) => {
    try {
      const updated = await Item.findByIdAndUpdate(
        req.params.id,
        { $set: req.body },
        { new: true, runValidators: true }
      );
      if (!updated) {
        throw new AppError("Item not found", 404, "NOT_FOUND");
      }
      res.status(200).json({
        success: true,
        data: updated,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  "/:id",
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const deleted = await Item.findByIdAndDelete(req.params.id);
      if (!deleted) {
        throw new AppError("Item not found", 404, "NOT_FOUND");
      }
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  }
);

export default router;
