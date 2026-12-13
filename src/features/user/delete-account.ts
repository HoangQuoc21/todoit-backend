import mongoose from "mongoose";
import { status } from "http-status";

import { SYSTEM_OWNER_ID } from "@/constants/system-owner";
import { cloudinaryService } from "@/services/cloudinary";
import { HttpError } from "@/types";
import { CategoryModel } from "../category/category.model";
import { NotificationModel } from "../notification/notification.model";
import { TodoModel } from "../todo/todo.model";
import { UserModel } from "./user.model";

export async function deleteAccount(userId: string, accessToken: string) {
  const imageUrls = await mongoose.connection.transaction(async (session) => {
    const user = await UserModel.findOneAndDelete(
      { _id: userId, accessToken },
      { session },
    );
    if (!user) {
      throw new HttpError(status.UNAUTHORIZED, "Invalid token", null);
    }

    const ownedTodos = { creatorId: user._id };
    const todoImages = await TodoModel.find({
      ...ownedTodos,
      imageUrl: { $type: "string" },
    })
      .select("imageUrl -_id")
      .session(session)
      .lean();
    await TodoModel.deleteMany(ownedTodos, { session });
    await NotificationModel.deleteMany({ userId: user._id }, { session });

    const privateCategories = { creatorId: user._id, isPublic: { $ne: true } };
    const categories = await CategoryModel.find(privateCategories)
      .select("_id")
      .session(session)
      .lean();
    if (categories.length) {
      await TodoModel.updateMany(
        { categoryId: { $in: categories.map(({ _id }) => _id) } },
        { $set: { categoryId: null } },
        { session },
      );
      await CategoryModel.deleteMany(privateCategories, { session });
    }

    await CategoryModel.updateMany(
      { creatorId: user._id, isPublic: true },
      { $set: { creatorId: SYSTEM_OWNER_ID } },
      { session },
    );

    return [user.imageUrl, ...todoImages.map(({ imageUrl }) => imageUrl)];
  });

  cleanUpAccountImages(imageUrls).catch((error) => {
    console.warn("Account image cleanup failed:", error);
  });
}

async function cleanUpAccountImages(imageUrls: (string | null | undefined)[]) {
  const checkedImages = new Set<string>();
  for (const url of imageUrls) {
    if (!url) continue;

    try {
      const publicId = cloudinaryService.getManagedImageId(url);
      if (!publicId || checkedImages.has(publicId)) continue;
      checkedImages.add(publicId);

      // Match the asset suffix across versions and image transformations.
      const escapedId = publicId.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
      const imageUrl = {
        $regex: new RegExp("/" + escapedId + "(?:\\.[a-z0-9]+)?(?:[?#].*)?$"),
      };
      if (await UserModel.exists({ imageUrl })) continue;
      if (await TodoModel.exists({ imageUrl })) continue;

      const result = await cloudinaryService.deleteImage(url);
      if (!result.success)
        console.warn("Account image cleanup:", result.message);
    } catch (error) {
      console.warn("Account image cleanup failed:", error);
    }
  }
}
