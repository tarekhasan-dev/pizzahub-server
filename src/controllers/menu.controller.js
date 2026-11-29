
import { ObjectId } from "mongodb";
import { getCollections } from "../config/db.js";

export async function getMenuItems(req, res, next) {
  try {
    const { menuItems, users } = await getCollections();

    const {
      q = "",
      search = "",
      category = "",
      location = "",
      sort = "",
    } = req.query;

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 8)
    );

    const filter = { status: "approved" };

    const keyword = q || search;

    if (keyword.trim()) {
      const escaped = keyword.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.itemName = { $regex: escaped, $options: "i" };
    }

    if (category) {
      filter.category = category;
    }

    if (location) {
      filter.location = location;
    }

    const sortOptions = {
      price_asc: { price: 1 },
      price_desc: { price: -1 },
    };

    const sortBy = sortOptions[sort] || { _id: -1 };

    const total = await menuItems.countDocuments(filter);

    const items = await menuItems
      .find(filter)
      .sort(sortBy)
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray();

    const vendorIds = [
      ...new Set(
        items
          .map((item) => item.vendorId)
          .filter(Boolean)
          .map(String)
      ),
    ];

    const vendorFilters = vendorIds.flatMap((id) => {
      const filters = [{ _id: id }, { id }];

      if (ObjectId.isValid(id)) {
        filters.push({ _id: new ObjectId(id) });
      }

      return filters;
    });

    const vendors = vendorFilters.length
      ? await users
          .find(
            { $or: vendorFilters },
            {
              projection: {
                businessName: 1,
                role: 1,
                subscriptionPlan: 1,
                subscriptionExpiresAt: 1,
              },
            }
          )
          .toArray()
      : [];

    const vendorMap = new Map();

    vendors.forEach((vendor) => {
      if (vendor._id) {
        vendorMap.set(String(vendor._id), vendor);
      }

      if (vendor.id) {
        vendorMap.set(String(vendor.id), vendor);
      }
    });

    const currentDate = new Date();

    const itemsWithVendor = items.map((item) => {
      const vendor = vendorMap.get(String(item.vendorId));

      const expiryDate = vendor?.subscriptionExpiresAt
        ? new Date(vendor.subscriptionExpiresAt)
        : null;

      const isPremium =
        vendor?.role === "vendor" &&
        vendor?.subscriptionPlan === "premium" &&
        expiryDate &&
        !Number.isNaN(expiryDate.getTime()) &&
        expiryDate > currentDate;

      return {
        ...item,
        vendor: vendor
          ? {
              businessName: vendor.businessName || "",
              isPremium: Boolean(isPremium),
            }
          : null,
      };
    });

    res.status(200).json({
      success: true,
      items: itemsWithVendor,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    next(error);
  }
}

export async function getMenuLocations(req, res, next) {
  try {
    const { menuItems } = await getCollections();

    const locations = await menuItems.distinct("location", {
      status: "approved",
    });

    res.status(200).json({
      success: true,
      locations: locations.filter(Boolean).sort(),
    });
  } catch (error) {
    next(error);
  }
}

export async function getMenuItemById(req, res, next) {
  try {
    const { menuItems, users } = await getCollections();
    const { id } = req.params;

    const filter = ObjectId.isValid(id)
      ? { _id: new ObjectId(id), status: "approved" }
      : { _id: id, status: "approved" };

    const item = await menuItems.findOne(filter);

    if (!item) {
      return res.status(404).json({
        success: false,
        message: "Menu item not found.",
      });
    }

    const vendorId = String(item.vendorId || "");

    const vendorFilters = [{ _id: vendorId }, { id: vendorId }];

    if (ObjectId.isValid(vendorId)) {
      vendorFilters.push({ _id: new ObjectId(vendorId) });
    }

    const vendor = vendorId
      ? await users.findOne(
          { $or: vendorFilters },
          {
            projection: {
              businessName: 1,
              role: 1,
              subscriptionPlan: 1,
              subscriptionExpiresAt: 1,
            },
          }
        )
      : null;

    const expiryDate = vendor?.subscriptionExpiresAt
      ? new Date(vendor.subscriptionExpiresAt)
      : null;

    const isPremium =
      vendor?.role === "vendor" &&
      vendor?.subscriptionPlan === "premium" &&
      expiryDate &&
      !Number.isNaN(expiryDate.getTime()) &&
      expiryDate > new Date();

    res.status(200).json({
      success: true,
      item: {
        ...item,
        vendor: vendor
          ? {
              businessName: vendor.businessName || "",
              isPremium: Boolean(isPremium),
            }
          : null,
      },
    });
  } catch (error) {
    next(error);
  }
}
