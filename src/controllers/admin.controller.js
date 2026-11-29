
import { ObjectId } from "mongodb";
import { getCollections } from "../config/db.js";
import { ApiError } from "../utils/ApiError.js";

export async function getAllMenuItems(req, res, next) {
  try {
    const { menuItems } = await getCollections();

    const items = await menuItems
      .find({})
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({
      success: true,
      items,
      total: items.length,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateMenuItemStatus(req, res, next) {
  try {
    const { menuItems } = await getCollections();
    const { id } = req.params;
    const { status } = req.body;

    if (!ObjectId.isValid(id)) {
      throw new ApiError(400, "Invalid menu item ID.");
    }

    if (!["approved", "rejected"].includes(status)) {
      throw new ApiError(400, "Invalid menu item status.");
    }

    const _id = new ObjectId(id);

    const result = await menuItems.updateOne(
      { _id },
      {
        $set: {
          status,
          reviewedAt: new Date(),
          updatedAt: new Date(),
        },
      }
    );

    if (!result.matchedCount) {
      throw new ApiError(404, "Menu item not found.");
    }

    res.status(200).json({
      success: true,
      message: `Menu item ${status} successfully.`,
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteMenuItem(req, res, next) {
  try {
    const { menuItems } = await getCollections();
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      throw new ApiError(400, "Invalid menu item ID.");
    }

    const result = await menuItems.deleteOne({
      _id: new ObjectId(id),
    });

    if (!result.deletedCount) {
      throw new ApiError(404, "Menu item not found.");
    }

    res.status(200).json({
      success: true,
      message: "Menu item deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
}
