import { model, Schema, type ClientSession } from "mongoose";
import { SCHEMA_NAME } from "@/constants";

const CategorySchema = new Schema({
  name: {
    type: String,
    required: true,
  },
  creatorId: {
    type: Schema.Types.ObjectId,
    ref: SCHEMA_NAME.USER,
    required: true,
  },
  isPublic: {
    type: Boolean,
    default: false,
  },
});

export const CategoryModel = model(SCHEMA_NAME.CATEGORY, CategorySchema);

export function lockCategoryForReference(id: string, session: ClientSession) {
  return CategoryModel.findOneAndUpdate(
    { _id: id },
    { $inc: { __v: 1 } },
    { session },
  );
}
