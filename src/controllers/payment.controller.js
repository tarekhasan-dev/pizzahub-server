
import { ObjectId } from "mongodb";
import { getStripe } from "../config/stripe.js";
import { getCollections } from "../config/db.js";
import { ApiError } from "../utils/ApiError.js";

const PREMIUM_PRICE = 2990;

function getCustomerId(req) {
  return String(req.currentUser._id);
}

function getValidItemId(id) {
  if (!ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid menu item ID.");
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

async function getTransactionsWithOrders(paymentTransactions, orders, customerId) {
  return Promise.all(
    paymentTransactions.map(async (transaction) => {
      const transactionOrders = await orders
        .find({
          transactionId: String(transaction._id),
          customerId,
        })
        .toArray();

      return {
        ...transaction,
        orders: transactionOrders,
      };
    })
  );
}

export async function createCheckoutSession(req, res, next) {
  try {
    const { plan, billingCycle } = req.body;

    if (plan !== "premium" || billingCycle !== "yearly") {
      throw new ApiError(400, "Invalid subscription plan.");
    }

    const { users } = await getCollections();

    const vendor = await users.findOne({
      _id: req.currentUser._id,
    });

    if (!vendor) {
      throw new ApiError(404, "Vendor not found.");
    }

    if (vendor.role !== "vendor") {
      throw new ApiError(403, "Only vendors can subscribe.");
    }

    const stripe = getStripe();

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer_email: vendor.email,
      line_items: [
        {
          price_data: {
            currency: "bdt",
            product_data: {
              name: "PizzaHub Premium - 1 Year",
            },
            unit_amount: PREMIUM_PRICE * 100,
            recurring: {
              interval: "year",
            },
          },
          quantity: 1,
        },
      ],
      metadata: {
        vendorId: String(vendor._id),
        plan: "premium",
        billingCycle: "yearly",
      },
      subscription_data: {
        metadata: {
          vendorId: String(vendor._id),
          plan: "premium",
        },
      },
      success_url: `${process.env.CLIENT_URL}/vendor/subscription/success`,
      cancel_url: `${process.env.CLIENT_URL}/vendor/subscription/cancel`,
    });

    res.status(200).json({
      success: true,
      checkoutUrl: session.url,
    });
  } catch (error) {
    next(error);
  }
}

export async function createOrderCheckoutSession(req, res, next) {
  let transactionId;
  let createdOrderIds = [];
  let stripeSessionId;

  try {
    const { users, menuItems, orders, transactions } =
      await getCollections();

    const customerId = getCustomerId(req);

    const {
      items,
      deliveryDate,
      deliveryAddress,
      message,
      paymentMethod,
    } = req.body;

    validateDeliveryDate(deliveryDate);

    const customer = await users.findOne({
      _id: req.currentUser._id,
    });

    if (!customer || customer.role !== "customer") {
      throw new ApiError(404, "Customer not found.");
    }

    const itemIds = items.map((item) =>
      getValidItemId(item.itemId)
    );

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

      if (
        typeof item.price !== "number" ||
        !Number.isFinite(item.price) ||
        item.price <= 0
      ) {
        throw new ApiError(400, "Invalid menu item price.");
      }
    }

    const existingOrder = await orders.findOne({
      customerId,
      itemId: {
        $in: items.map((item) => item.itemId),
      },
      deliveryDate,
      status: {
        $in: ["pending", "accepted"],
      },
    });

    if (existingOrder) {
      throw new ApiError(
        409,
        "You already have an active order for one or more items on this date."
      );
    }

    const lineItems = items.map((requestedItem) => {
      const item = menuItemMap.get(requestedItem.itemId);

      return {
        price_data: {
          currency: "bdt",
          product_data: {
            name: item.itemName,
          },
          unit_amount: Math.round(item.price * 100),
        },
        quantity: requestedItem.quantity,
      };
    });

    const totalAmount = lineItems.reduce(
      (total, lineItem) =>
        total +
        lineItem.price_data.unit_amount * lineItem.quantity,
      0
    );

    if (!Number.isSafeInteger(totalAmount) || totalAmount <= 0) {
      throw new ApiError(400, "Invalid order amount.");
    }

    transactionId = String(new ObjectId());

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
          paymentStatus: "pending",
          paymentMethod,
          transactionId,
          createdAt: new Date(),
        })
      );
    });

    const orderResult = await orders.insertMany(newOrders, {
      ordered: true,
    });

    createdOrderIds = Object.values(orderResult.insertedIds).map(
      (id) => String(id)
    );

    await transactions.insertOne({
      _id: transactionId,
      customerId,
      orderIds: createdOrderIds,
      amount: totalAmount,
      currency: "bdt",
      paymentMethod,
      status: "pending",
      createdAt: new Date(),
    });

    if (paymentMethod === "stripe") {
      const stripe = getStripe();

      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer_email: customer.email,
        line_items: lineItems,
        metadata: {
          transactionId,
          customerId,
          paymentType: "customer_order",
        },
        payment_intent_data: {
          metadata: {
            transactionId,
            customerId,
            paymentType: "customer_order",
          },
        },
        success_url: `${process.env.CLIENT_URL}/profile?tab=payments&payment=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${process.env.CLIENT_URL}/profile?tab=payments&payment=cancelled`,
      });

      stripeSessionId = session.id;

      await transactions.updateOne(
        { _id: transactionId },
        {
          $set: {
            stripeSessionId: session.id,
            updatedAt: new Date(),
          },
        }
      );

      return res.status(200).json({
        success: true,
        paymentRequired: true,
        checkoutUrl: session.url,
        transactionId,
      });
    }

    return res.status(201).json({
      success: true,
      paymentRequired: false,
      message: "Order placed successfully.",
      transactionId,
      orders: newOrders.map((order, index) => ({
        _id: createdOrderIds[index],
        ...order,
      })),
      total: newOrders.length,
    });
  } catch (error) {
    if (transactionId) {
      if (stripeSessionId) {
        try {
          const stripe = getStripe();

          await stripe.checkout.sessions.expire(stripeSessionId);
        } catch (expireError) {
          console.error(
            "Failed to expire Stripe Checkout Session:",
            expireError.message
          );
        }
      }

      try {
        const { orders, transactions } = await getCollections();

        await orders.deleteMany({
          transactionId,
        });

        await transactions.deleteOne({
          _id: transactionId,
        });
      } catch (cleanupError) {
        console.error(
          "Failed to clean up incomplete checkout:",
          cleanupError.message
        );
      }
    }

    next(error);
  }
}

export async function getMyPaymentHistory(req, res, next) {
  try {
    const { transactions, orders } = await getCollections();

    const customerId = getCustomerId(req);

    const paymentHistory = await transactions
      .find({
        customerId,
        paymentMethod: {
          $in: ["stripe", "cod", "bkash", "nagad"],
        },
      })
      .sort({ createdAt: -1 })
      .toArray();

    const historyWithOrders = await getTransactionsWithOrders(
      paymentHistory,
      orders,
      customerId
    );

    res.status(200).json({
      success: true,
      total: historyWithOrders.length,
      transactions: historyWithOrders,
    });
  } catch (error) {
    next(error);
  }
}

export async function getMyPendingPayments(req, res, next) {
  try {
    const { transactions, orders } = await getCollections();

    const customerId = getCustomerId(req);

    const pendingPayments = await transactions
      .find({
        customerId,
        status: "pending",
        paymentMethod: {
          $in: ["stripe", "cod", "bkash", "nagad"],
        },
      })
      .sort({ createdAt: -1 })
      .toArray();

    const pendingWithOrders = await getTransactionsWithOrders(
      pendingPayments,
      orders,
      customerId
    );

    res.status(200).json({
      success: true,
      total: pendingWithOrders.length,
      transactions: pendingWithOrders,
    });
  } catch (error) {
    next(error);
  }
}
