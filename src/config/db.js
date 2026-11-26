
import dns from "node:dns";
import { MongoClient } from "mongodb";

// ISP DNS সমস্যা এড়ানোর জন্য
dns.setServers(["8.8.8.8", "1.1.1.1"]);

let client;
let db;

export async function connectDB() {
  if (db) return db;

  client = new MongoClient(process.env.MONGODB_URI);

  await client.connect();

  db = client.db("pizzahub");

  return db;
}

// Better Auth-এর জন্য একই MongoDB Client
export function getMongoClient() {
  if (!client) {
    throw new Error("Database is not connected yet");
  }

  return client;
}

// Business Collections
export async function getCollections() {
  const database = await connectDB();

  return {
    users: database.collection("user"),
    menuItems: database.collection("menuItems"),
    orders: database.collection("orders"),
    transactions: database.collection("transactions"),
  };
}
