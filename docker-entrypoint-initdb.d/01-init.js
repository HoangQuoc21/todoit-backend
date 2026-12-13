const targetDb = process.env.MONGO_INITDB_DATABASE;
const systemOwnerId = ObjectId("000000000000000000000001");
const categoryNames = [
  "Personal",
  "Work",
  "Learning",
  "Health",
  "Shopping",
  "Other",
];

const target = db.getSiblingDB(targetDb);

target.categories.bulkWrite(
  categoryNames.map((name) => ({
    updateOne: {
      filter: { name, creatorId: systemOwnerId },
      update: {
        $set: { isPublic: true },
        $setOnInsert: { name, creatorId: systemOwnerId },
      },
      upsert: true,
    },
  })),
);
