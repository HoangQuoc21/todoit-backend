import type { RequestHandler } from "express";
import {
  HttpError,
  type ApiResponse,
  type Category,
  type ListResponse,
} from "@/types";
import { status } from "http-status";
import { errorHelper, tokenHelper } from "@/helpers";
import { PAGINATION } from "@/constants";
import mongoose from "mongoose";
import { CategoryModel, lockCategoryForReference } from "./category.model";
import { lockUserForReference } from "../user/user.model";
import { ObjectId } from "mongodb";
import { TodoModel } from "../todo";

const getCategories: RequestHandler = async (
  req: {
    query: { page?: number; size?: number };
  },
  res,
  next,
) => {
  if (errorHelper.handleValidationError(req as any, next)) return;

  try {
    const userId = tokenHelper.parseTokenFromRequestHeader(req as any).userId;
    const page = req.query.page ?? Number(PAGINATION.DEFAULT_PAGE);
    const size = req.query.size ?? Number(PAGINATION.DEFAULT_SIZE);

    const totalItems = await CategoryModel.countDocuments({
      $or: [{ isPublic: true }, { creatorId: new ObjectId(userId) }],
    });
    const totalPages = Math.ceil(totalItems / size);
    const items = await CategoryModel.find({
      $or: [{ isPublic: true }, { creatorId: new ObjectId(userId) }],
    })
      .sort({ name: 1 })
      .skip(page * size)
      .limit(size);

    const response: ApiResponse<ListResponse<Category>> = {
      success: true,
      message: "Get categories successfully",
      errors: null,
      data: {
        meta: {
          page,
          size,
          totalItems,
          totalPages,
        },
        items: items.map((category) => ({
          id: category._id.toString(),
          name: category.name,
          isPublic: category.isPublic,
          isOwner: category.creatorId.toString() === userId,
        })),
      },
    };

    return res.status(status.OK).json(response);
  } catch (err) {
    next(errorHelper.createServerError(err as HttpError));
  }
};

const getCategory: RequestHandler<{ id: string }> = async (req, res, next) => {
  if (errorHelper.handleValidationError(req, next)) return;

  const { id } = req.params;
  const userId = tokenHelper.parseTokenFromRequestHeader(req).userId;

  try {
    const category = await CategoryModel.findById(id);

    if (!category) {
      const error = new HttpError(status.NOT_FOUND, "Category not found", null);
      throw error;
    }

    const response: ApiResponse<Category> = {
      success: true,
      message: "Get category successfully",
      errors: null,
      data: {
        id: category._id.toString(),
        name: category.name,
        isPublic: category.isPublic,
        isOwner: category.creatorId.toString() === userId,
      },
    };

    return res.status(status.OK).json(response);
  } catch (err) {
    next(errorHelper.createServerError(err as HttpError));
  }
};

const createCategory: RequestHandler<
  {},
  {},
  { name: string; isPublic: boolean }
> = async (req, res, next) => {
  if (errorHelper.handleValidationError(req, next)) return;

  const { name, isPublic } = req.body;
  const creatorId = tokenHelper.parseTokenFromRequestHeader(req).userId;

  try {
    const newCategory = await mongoose.connection.transaction(
      async (session) => {
        if (!(await lockUserForReference(creatorId, session))) {
          throw new HttpError(status.UNAUTHORIZED, "Invalid token", null);
        }

        const findingName = name.trim().toLowerCase();
        const existedCategory = await CategoryModel.findOne({
          name: { $regex: new RegExp(`^${findingName}$`, "i") },
          creatorId: new ObjectId(creatorId),
        }).session(session);
        if (existedCategory) {
          throw new HttpError(
            status.BAD_REQUEST,
            "Category already exists",
            null,
          );
        }

        const category = new CategoryModel({
          name,
          isPublic,
          creatorId: new ObjectId(creatorId),
        });
        return category.save({ session });
      },
    );

    const response: ApiResponse<Category> = {
      success: true,
      message: "Category created successfully",
      errors: null,
      data: {
        id: newCategory._id.toString(),
        name: newCategory.name,
        isPublic: newCategory.isPublic,
        isOwner: newCategory.creatorId.toString() === creatorId,
      },
    };

    return res.status(status.CREATED).json(response);
  } catch (err) {
    next(errorHelper.createServerError(err as HttpError));
  }
};

const editCategory: RequestHandler<
  { id: string },
  {},
  { name: string; isPublic: boolean }
> = async (req, res, next) => {
  if (errorHelper.handleValidationError(req, next)) return;

  const { id } = req.params;
  const { name, isPublic } = req.body;
  const userId = tokenHelper.parseTokenFromRequestHeader(req).userId;

  try {
    const category = await CategoryModel.findOneAndUpdate(
      { _id: id, creatorId: userId },
      { $set: { name, isPublic } },
      { returnDocument: "after", runValidators: true },
    );
    if (!category) {
      if (!(await CategoryModel.exists({ _id: id }))) {
        throw new HttpError(status.NOT_FOUND, "Category not found", null);
      }
      throw new HttpError(
        status.FORBIDDEN,
        "You do not have permission to edit this category",
        null,
      );
    }

    const response: ApiResponse<Category> = {
      success: true,
      message: "Category updated successfully",
      errors: null,
      data: {
        id: category._id.toString(),
        name: category.name,
        isPublic: category.isPublic,
        isOwner: category.creatorId.toString() === userId,
      },
    };

    return res.status(status.OK).json(response);
  } catch (err) {
    next(errorHelper.createServerError(err as HttpError));
  }
};

const deleteCategory: RequestHandler<{ id: string }> = async (
  req,
  res,
  next,
) => {
  if (errorHelper.handleValidationError(req, next)) return;

  const { id } = req.params;
  const userId = tokenHelper.parseTokenFromRequestHeader(req).userId;

  try {
    await mongoose.connection.transaction(async (session) => {
      const category = await lockCategoryForReference(id, session);
      if (!category) {
        throw new HttpError(status.NOT_FOUND, "Category not found", null);
      }
      if (category.creatorId.toString() !== userId) {
        throw new HttpError(
          status.FORBIDDEN,
          "You do not have permission to delete this category",
          null,
        );
      }
      if (await TodoModel.exists({ categoryId: id }).session(session)) {
        throw new HttpError(
          status.BAD_REQUEST,
          "Cannot delete category that is being used by todos",
          null,
        );
      }

      await category.deleteOne({ session });
    });

    const response: ApiResponse = {
      success: true,
      message: "Category deleted successfully",
      errors: null,
      data: null,
    };

    return res.status(status.OK).json(response);
  } catch (err) {
    next(errorHelper.createServerError(err as HttpError));
  }
};

export const categoryController = {
  getCategories,
  getCategory,
  createCategory,
  deleteCategory,
  editCategory,
};
