import "dotenv/config";
import dns from "node:dns";
import { MongoClient } from "mongodb";

if (process.env.NODE_ENV !== "production") {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
}

if (!process.env.MONGODB_URI) {
  throw new Error("MONGODB_URI is missing in .env");
}

const client = new MongoClient(process.env.MONGODB_URI, {
  serverSelectionTimeoutMS: 10000,
});

const db = client.db("pizzahub");

let connectPromise = null;

export function getMongoClient() {
  return client;
}

export function getDB() {
  return db;
}

export async function connectDB() {
  if (!connectPromise) {
    connectPromise = client
      .connect()
      .then(() => db.command({ ping: 1 }))
      .catch((error) => {
        connectPromise = null;
        throw error;
      });
  }

  await connectPromise;

  return db;
}

export async function getCollections() {
  await connectDB();

  return {
    users: db.collection("user"),
    menuItems: db.collection("menuItems"),
    orders: db.collection("orders"),
    transactions: db.collection("transactions"),
  };
}