
import { ObjectId } from "mongodb";
import { getCollections } from "../config/db.js";

function getVendorIdQuery(vendorId) {
  const possibleIds = [{ _id: vendorId }];

  if (/^[a-fA-F0-9]{24}$/.test(vendorId)) {
    possibleIds.push({
      _id: new ObjectId(vendorId),
    });
  }

  return {
    $or: possibleIds,
    role: "vendor",
  };
}

export async function activatePremium(vendorId, expiresAt) {
  const { users } = await getCollections();

  const result = await users.updateOne(
    getVendorIdQuery(vendorId),
    {
      $set: {
        subscriptionPlan: "premium",
        subscriptionExpiresAt: expiresAt,
      },
    }
  );

  if (result.matchedCount === 0) {
    throw new Error("Vendor not found.");
  }

  return result;
}

export async function deactivatePremium(vendorId) {
  const { users } = await getCollections();

  const result = await users.updateOne(
    getVendorIdQuery(vendorId),
    {
      $set: {
        subscriptionPlan: "free",
      },
      $unset: {
        subscriptionExpiresAt: "",
      },
    }
  );

  return result;
}
