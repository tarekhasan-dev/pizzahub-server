
import { ObjectId } from "mongodb";
import { getCollections } from "../config/db.js";
import { ApiError } from "../utils/ApiError.js";

function getUserId(req) {
  return String(req.currentUser._id);
}

function getValidId(id) {
  if (!ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid ID.");
  }

  return new ObjectId(id);
}

function validateDeliveryDate(deliveryDate) {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(deliveryDate);

  if (!dateMatch) {
    throw new ApiError(400, "Invalid delivery date.");
  }

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);

  const parsedDate = new Date(Date.UTC(year, month - 1, day));

  if (
    parsedDate.getUTCFullYear() !== year ||
    parsedDate.getUTCMonth() !== month - 1 ||
    parsedDate.getUTCDate() !== day
  ) {
    throw new ApiError(400, "Invalid delivery date.");
  }
}

export async function createOrder(req, res, next) {
  try {
    const { users, menuItems, orders } = await getCollections();
    const customerId = getUserId(req);
    const itemId = getValidId(req.body.itemId);

    const item = await menuItems.findOne({
      _id: itemId,
      status: "approved",
    });

    if (!item) {
      throw new ApiError(404, "Menu item not found or unavailable.");
    }

    if (String(item.vendorId) === customerId) {
      throw new ApiError(403, "You cannot order your own menu item.");
    }

    const { deliveryDate, deliveryAddress, message } = req.body;

    validateDeliveryDate(deliveryDate);

    const existingOrder = await orders.findOne({
      customerId,
      itemId: String(itemId),
      deliveryDate,
      status: { $in: ["pending", "accepted"] },
    });

    if (existingOrder) {
      throw new ApiError(
        409,
        "You already have an active order for this item and date."
      );
    }

    const customer = await users.findOne({
      _id: req.currentUser._id,
    });

    if (!customer) {
      throw new ApiError(404, "Customer not found.");
    }

    const order = {
      itemId: String(itemId),
      vendorId: item.vendorId,
      customerId,
      deliveryDate,
      deliveryAddress,
      message: message || "",
      status: "pending",
      createdAt: new Date(),
    };

    const result = await orders.insertOne(order);

    res.status(201).json({
      success: true,
      message: "Order placed successfully.",
      order: {
        _id: result.insertedId,
        ...order,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function createBulkOrder(req, res, next) {
  try {
    const { users, menuItems, orders } = await getCollections();

    const customerId = getUserId(req);
    const { items, deliveryDate, deliveryAddress, message } = req.body;

    const customer = await users.findOne({
      _id: req.currentUser._id,
    });

    if (!customer) {
      throw new ApiError(404, "Customer not found.");
    }

    validateDeliveryDate(deliveryDate);

    const itemIds = items.map((item) => getValidId(item.itemId));

    const menuItemList = await menuItems
      .find({
        _id: { $in: itemIds },
        status: "approved",
      })
      .toArray();

    const menuItemMap = new Map(
      menuItemList.map((item) => [String(item._id), item])
    );

    for (const requestedItem of items) {
      const item = menuItemMap.get(requestedItem.itemId);

      if (!item) {
        throw new ApiError(
          404,
          `Menu item ${requestedItem.itemId} not found or unavailable.`
        );
      }

      if (String(item.vendorId) === customerId) {
        throw new ApiError(
          403,
          "You cannot order your own menu item."
        );
      }
    }

    const existingOrder = await orders.findOne({
      customerId,
      itemId: {
        $in: items.map((item) => item.itemId),
      },
      deliveryDate,
      status: { $in: ["pending", "accepted"] },
    });

    if (existingOrder) {
      throw new ApiError(
        409,
        "You already have an active order for one or more items on this date."
      );
    }

    const newOrders = items.flatMap((requestedItem) => {
      const item = menuItemMap.get(requestedItem.itemId);

      return Array.from(
        { length: requestedItem.quantity },
        () => ({
          itemId: String(item._id),
          vendorId: item.vendorId,
          customerId,
          deliveryDate,
          deliveryAddress,
          message: message || "",
          status: "pending",
          createdAt: new Date(),
        })
      );
    });

    const result = await orders.insertMany(newOrders, {
      ordered: true,
    });

    const createdOrders = newOrders.map((order, index) => ({
      _id: result.insertedIds[index],
      ...order,
    }));

    res.status(201).json({
      success: true,
      message: "All orders placed successfully.",
      orders: createdOrders,
      total: createdOrders.length,
    });
  } catch (error) {
    next(error);
  }
}

export async function getMyOrders(req, res, next) {
  try {
    const { orders, menuItems } = await getCollections();

    const customerOrders = await orders
      .find({ customerId: getUserId(req) })
      .sort({ createdAt: -1 })
      .toArray();

    const itemIds = [
      ...new Set(
        customerOrders
          .map((order) => order.itemId)
          .filter((id) => ObjectId.isValid(id))
      ),
    ].map((id) => new ObjectId(id));

    const menuItemList = itemIds.length
      ? await menuItems
          .find(
            { _id: { $in: itemIds } },
            {
              projection: {
                itemName: 1,
                category: 1,
                description: 1,
                price: 1,
                location: 1,
                images: 1,
              },
            }
          )
          .toArray()
      : [];

    const menuItemMap = new Map(
      menuItemList.map((item) => [String(item._id), item])
    );

    const items = customerOrders.map((order) => ({
      ...order,
      item: menuItemMap.get(String(order.itemId)) || null,
    }));

    res.status(200).json({
      success: true,
      orders: items,
      total: items.length,
    });
  } catch (error) {
    next(error);
  }
}

export async function cancelOrder(req, res, next) {
  try {
    const { orders } = await getCollections();
    const _id = getValidId(req.params.id);

    const result = await orders.updateOne(
      {
        _id,
        customerId: getUserId(req),
        status: "pending",
      },
      {
        $set: {
          status: "cancelled",
          updatedAt: new Date(),
        },
      }
    );

    if (!result.matchedCount) {
      throw new ApiError(
        404,
        "Order not found or cannot be cancelled."
      );
    }

    res.status(200).json({
      success: true,
      message: "Order cancelled successfully.",
    });
  } catch (error) {
    next(error);
  }
}

export async function getVendorOrders(req, res, next) {
  try {
    const { orders } = await getCollections();

    const items = await orders
      .find({ vendorId: getUserId(req) })
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({
      success: true,
      orders: items,
      total: items.length,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateOrderStatus(req, res, next) {
  try {
    const { orders } = await getCollections();
    const _id = getValidId(req.params.id);
    const { status } = req.body;

    if (!["accepted", "rejected"].includes(status)) {
      throw new ApiError(400, "Invalid order status.");
    }

    const result = await orders.updateOne(
      {
        _id,
        vendorId: getUserId(req),
        status: "pending",
      },
      {
        $set: {
          status,
          updatedAt: new Date(),
        },
      }
    );

    if (!result.matchedCount) {
      throw new ApiError(
        404,
        "Order not found or already processed."
      );
    }

    res.status(200).json({
      success: true,
      message: `Order ${status} successfully.`,
    });
  } catch (error) {
    next(error);
  }
}
