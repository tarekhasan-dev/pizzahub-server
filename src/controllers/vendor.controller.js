
import { ObjectId } from "mongodb";
import { getCollections } from "../config/db.js";
import { ApiError } from "../utils/ApiError.js";

async function uploadImages(files) {
  const apiKey = process.env.IMGBB_API_KEY;

  if (!apiKey) {
    throw new ApiError(500, "ImgBB API key is missing.");
  }

  const uploadedImages = [];

  for (const file of files) {
    const formData = new FormData();
    formData.append("image", file.buffer.toString("base64"));

    const response = await fetch(
      `https://api.imgbb.com/1/upload?key=${apiKey}`,
      {
        method: "POST",
        body: formData,
      }
    );

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new ApiError(502, "Image upload failed.");
    }

    uploadedImages.push(result.data.url);
  }

  return uploadedImages;
}

function getVendorId(req) {
  return String(req.currentUser._id);
}

function getItemId(id) {
  if (!ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid menu item ID.");
  }

  return new ObjectId(id);
}

async function checkPremiumStatus(vendor, users) {
  const isPremium =
    vendor.subscriptionPlan === "premium" &&
    vendor.subscriptionExpiresAt &&
    new Date(vendor.subscriptionExpiresAt) > new Date();

  if (
    vendor.subscriptionPlan === "premium" &&
    !isPremium
  ) {
    await users.updateOne(
      { _id: vendor._id },
      {
        $set: { subscriptionPlan: "free" },
        $unset: { subscriptionExpiresAt: "" },
      }
    );
  }

  return Boolean(isPremium);
}

export async function createMenuItem(req, res, next) {
  try {
    const files = req.files || [];

    if (!files.length) {
      throw new ApiError(400, "At least one menu image is required.");
    }

    const { users, menuItems } = await getCollections();
    const vendorId = getVendorId(req);

    const vendor = await users.findOne({
      _id: req.currentUser._id,
    });

    if (!vendor) {
      throw new ApiError(404, "Vendor not found.");
    }

    const isPremium = await checkPremiumStatus(vendor, users);

    if (!isPremium) {
      const activeCount = await menuItems.countDocuments({
        vendorId,
        status: { $in: ["pending", "approved"] },
      });

      if (activeCount >= 3) {
        throw new ApiError(
          403,
          "Free plan allows only 3 active menu items. Upgrade to Premium."
        );
      }
    }

    const images = await uploadImages(files);

    const menuItem = {
      vendorId,
      itemName: req.body.itemName,
      category: req.body.category,
      description: req.body.description,
      price: req.body.price,
      location: req.body.location,
      images,
      status: "pending",
      createdAt: new Date(),
    };

    const result = await menuItems.insertOne(menuItem);

    res.status(201).json({
      success: true,
      message: "Menu item submitted for admin approval.",
      item: { _id: result.insertedId, ...menuItem },
    });
  } catch (error) {
    next(error);
  }
}

export async function getMyMenuItems(req, res, next) {
  try {
    const { menuItems } = await getCollections();

    const items = await menuItems
      .find({ vendorId: getVendorId(req) })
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

export async function updateMenuItem(req, res, next) {
  try {
    const { menuItems } = await getCollections();
    const _id = getItemId(req.params.id);

    const item = await menuItems.findOne({
      _id,
      vendorId: getVendorId(req),
    });

    if (!item) {
      throw new ApiError(404, "Menu item not found.");
    }

    const updates = {};

    for (const field of [
      "itemName",
      "category",
      "description",
      "price",
      "location",
    ]) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (req.files?.length) {
      updates.images = await uploadImages(req.files);
    }

    if (!Object.keys(updates).length) {
      throw new ApiError(400, "No changes provided.");
    }

    updates.status = "pending";
    updates.updatedAt = new Date();

    await menuItems.updateOne(
      { _id, vendorId: getVendorId(req) },
      { $set: updates }
    );

    const updatedItem = await menuItems.findOne({ _id });

    res.status(200).json({
      success: true,
      message: "Menu item updated and sent for admin review.",
      item: updatedItem,
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteMenuItem(req, res, next) {
  try {
    const { menuItems } = await getCollections();
    const _id = getItemId(req.params.id);

    const result = await menuItems.deleteOne({
      _id,
      vendorId: getVendorId(req),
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
