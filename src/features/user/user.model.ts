import { model, Schema, type ClientSession } from "mongoose";
import { SCHEMA_NAME } from "@/constants/schema-name";

const UserSchema = new Schema({
  email: {
    type: String,
    required: true,
  },
  password: {
    type: String,
    required: true,
  },
  name: {
    type: String,
    required: true,
  },
  imageUrl: {
    type: String,
    required: false,
  },
  pushToken: {
    type: String,
    required: false,
  },
  accessToken: {
    type: String,
    required: false,
  },
});

UserSchema.index(
  { email: 1 },
  {
    name: "unique_user_email",
    unique: true,
    partialFilterExpression: { email: { $type: "string" } },
  },
);

export const UserModel = model(SCHEMA_NAME.USER, UserSchema);

export function lockUserForReference(userId: string, session: ClientSession) {
  // A write on the parent conflicts with account deletion before a child can be inserted.
  return UserModel.findOneAndUpdate(
    { _id: userId },
    { $inc: { __v: 1 } },
    { session },
  );
}
