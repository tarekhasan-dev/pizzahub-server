
import { ObjectId } from "mongodb";
import { getCollections } from "../config/db.js";
import { ApiError } from "../utils/ApiError.js";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getUserIdQuery(id) {
  const possibleIds = [{ _id: id }, { id }];

  if (ObjectId.isValid(id) && id.length === 24) {
    possibleIds.push({ _id: new ObjectId(id) });
  }

  return { $or: possibleIds };
}

export async function getAllUsers(req, res, next) {
  try {
    const { users } = await getCollections();

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      50,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
    );

    const search = String(req.query.search || "").trim();
    const role = String(req.query.role || "").trim();

    const filter = {};

    if (["customer", "vendor", "admin"].includes(role)) {
      filter.role = role;
    }

    if (search) {
      const searchRegex = new RegExp(escapeRegex(search), "i");

      filter.$or = [
        { name: searchRegex },
        { email: searchRegex },
        { businessName: searchRegex },
      ];
    }

    const skip = (page - 1) * limit;

    const projection = {
      name: 1,
      email: 1,
      image: 1,
      role: 1,
      isBlocked: 1,
      businessName: 1,
      subscriptionPlan: 1,
      subscriptionExpiresAt: 1,
      createdAt: 1,
    };

    const [usersList, totalUsers] = await Promise.all([
      users
        .find(filter, { projection })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      users.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      users: usersList,
      pagination: {
        currentPage: page,
        limit,
        totalUsers,
        totalPages: Math.ceil(totalUsers / limit),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getUserById(req, res, next) {
  try {
    const { users } = await getCollections();
    const { id } = req.params;

    if (!id || id.length > 100) {
      throw new ApiError(400, "Invalid user ID.");
    }

    const user = await users.findOne(getUserIdQuery(id), {
      projection: {
        name: 1,
        email: 1,
        image: 1,
        role: 1,
        isBlocked: 1,
        businessName: 1,
        subscriptionPlan: 1,
        subscriptionExpiresAt: 1,
        createdAt: 1,
        updatedAt: 1,
      },
    });

    if (!user) {
      throw new ApiError(404, "User not found.");
    }

    res.status(200).json({
      success: true,
      user,
    });
  } catch (error) {
    next(error);
  }
}
