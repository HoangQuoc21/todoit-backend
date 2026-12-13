import { setTimeout as delay } from "node:timers/promises";
import dotenv from "dotenv";
import express from "express";
import bodyParser from "body-parser";
import mongoose from "mongoose";
import cors from "cors";
import swaggerUi from "swagger-ui-express";

import { swaggerService, cloudinaryService } from "./src/services";
import { middlewares } from "./src/middlewares";
import { isDuplicateKeyError } from "./src/features/user/user-email";
import { UserModel } from "./src/features/user/user.model";
import {
  authRouter,
  categoryRouter,
  notificationRouter,
  todoRouter,
  uploadRouter,
  userRouter,
} from "./src/features";

dotenv.config({ override: true, debug: true });
cloudinaryService.config();

const BE_PORT = process.env.BE_PORT;
const MONGO_HOST = process.env.MONGO_HOST || "127.0.0.1";
const DATABASE_NAME = process.env.MONGO_INITDB_DATABASE;
const MONGODB_URI = `mongodb://${MONGO_HOST}:27017/${encodeURIComponent(DATABASE_NAME ?? "")}?replicaSet=rs0&directConnection=true`;

const app = express();

app.use(express.json());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(cors());

app.get("/", middlewares.rootHandler);
app.use(
  "/api-docs",
  swaggerUi.serve,
  swaggerUi.setup(swaggerService.specification),
);
app.use("/auth", authRouter);
app.use("/category", categoryRouter);
app.use("/notification", notificationRouter);
app.use("/todo", todoRouter);
app.use("/upload", uploadRouter);
app.use("/user", userRouter);
app.use(middlewares.notFoundHandler);
app.use(middlewares.errorHandler);

async function connectToPrimary() {
  const client = new mongoose.mongo.MongoClient(MONGODB_URI, {
    authSource: "admin",
    auth: {
      username: process.env.MONGO_INITDB_ROOT_USERNAME,
      password: process.env.MONGO_INITDB_ROOT_PASSWORD,
    },
  });

  try {
    await client.connect();
    const admin = client.db("admin");
    const deadline = Date.now() + 30_000;
    do {
      const server = await admin.command({ hello: 1 });
      if (server.setName === "rs0" && server.isWritablePrimary) {
        mongoose.connection.setClient(client);
        return;
      }
      await delay(1_000);
    } while (Date.now() < deadline);

    throw new Error("MongoDB replica set rs0 has no writable primary.");
  } catch (error) {
    await client.close();
    throw error;
  }
}

try {
  await connectToPrimary();
  await UserModel.init();
  console.log(`--> Connected to MongoDB database: ${DATABASE_NAME}`);
  app.listen(BE_PORT, () => {
    console.log(`--> Todoit server is running on http://localhost:${BE_PORT}`);
    console.log(
      `--> API documentation available at http://localhost:${BE_PORT}/api-docs`,
    );
  });
} catch (err) {
  if (isDuplicateKeyError(err)) {
    console.error(
      "--> Cannot create the unique user email index: duplicate emails exist.",
    );
  } else {
    console.error("--> Failed to start Todoit backend", err);
  }
  await mongoose.disconnect();
  process.exitCode = 1;
}
