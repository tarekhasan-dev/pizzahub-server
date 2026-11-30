
import { getStripe } from "../config/stripe.js";
import { getCollections } from "../config/db.js";
import {
  activatePremium,
  deactivatePremium,
} from "../services/subscription.service.js";

async function getSubscriptionVendorId(subscription, transactions) {
  const metadataVendorId = subscription.metadata?.vendorId;

  if (metadataVendorId) {
    return metadataVendorId;
  }

  const transaction = await transactions.findOne({
    stripeSubscriptionId: subscription.id,
  });

  return transaction?.vendorId || null;
}

async function updateTransactionStatus(
  transactions,
  subscriptionId,
  status
) {
  await transactions.updateOne(
    { stripeSubscriptionId: subscriptionId },
    {
      $set: { status },
    }
  );
}

async function handleCustomerPaymentSuccess(
  session,
  transactions,
  orders
) {
  const { transactionId, customerId, paymentType } =
    session.metadata || {};

  if (
    paymentType !== "customer_order" ||
    !transactionId ||
    !customerId
  ) {
    throw new Error("Invalid customer payment metadata.");
  }

  if (session.payment_status !== "paid") {
    return;
  }

  const transaction = await transactions.findOne({
    _id: transactionId,
    customerId,
    paymentMethod: "stripe",
  });

  if (!transaction) {
    throw new Error("Customer transaction not found.");
  }

  if (
    transaction.stripeSessionId &&
    transaction.stripeSessionId !== session.id
  ) {
    throw new Error("Stripe Checkout Session mismatch.");
  }

  if (
    transaction.amount !== session.amount_total ||
    transaction.currency !== session.currency
  ) {
    throw new Error("Stripe payment amount or currency mismatch.");
  }

  if (
    transaction.status !== "pending" &&
    transaction.status !== "completed"
  ) {
    return;
  }

  await transactions.updateOne(
    {
      _id: transactionId,
      customerId,
      status: "pending",
    },
    {
      $set: {
        status: "completed",
        stripeSessionId: session.id,
        paymentIntentId:
          typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.payment_intent?.id || null,
        paidAt: new Date(),
        updatedAt: new Date(),
      },
    }
  );

  await orders.updateMany(
    {
      transactionId,
      customerId,
      paymentStatus: "pending",
    },
    {
      $set: {
        paymentStatus: "paid",
        paidAt: new Date(),
        updatedAt: new Date(),
      },
    }
  );
}

async function handleCustomerPaymentFailure(
  metadata,
  transactions,
  orders,
  status,
  stripeSessionId = null
) {
  const { transactionId, customerId, paymentType } =
    metadata || {};

  if (
    paymentType !== "customer_order" ||
    !transactionId ||
    !customerId
  ) {
    return;
  }

  const transaction = await transactions.findOne({
    _id: transactionId,
    customerId,
    paymentMethod: "stripe",
  });

  if (!transaction || transaction.status !== "pending") {
    return;
  }

  if (
    stripeSessionId &&
    transaction.stripeSessionId &&
    transaction.stripeSessionId !== stripeSessionId
  ) {
    return;
  }

  await transactions.updateOne(
    {
      _id: transactionId,
      customerId,
      status: "pending",
    },
    {
      $set: {
        status,
        updatedAt: new Date(),
      },
    }
  );

  await orders.updateMany(
    {
      transactionId,
      customerId,
      paymentStatus: "pending",
    },
    {
      $set: {
        paymentStatus: status,
        updatedAt: new Date(),
      },
    }
  );
}

export async function handleStripeWebhook(req, res, next) {
  try {
    const stripe = getStripe();
    const signature = req.headers["stripe-signature"];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!webhookSecret) {
      throw new Error("STRIPE_WEBHOOK_SECRET is missing.");
    }

    if (!signature) {
      return res.status(400).json({
        success: false,
        message: "Stripe signature is missing.",
      });
    }

    const event = stripe.webhooks.constructEvent(
      req.body,
      signature,
      webhookSecret
    );

    const { transactions, orders } = await getCollections();

    if (event.type === "checkout.session.completed") {
      const session = event.data.object;

      if (session.mode === "subscription") {
        const vendorId = session.metadata?.vendorId;
        const plan = session.metadata?.plan;

        const subscriptionId =
          typeof session.subscription === "string"
            ? session.subscription
            : session.subscription?.id;

        if (!vendorId || plan !== "premium" || !subscriptionId) {
          throw new Error("Invalid subscription metadata.");
        }

        const subscription =
          await stripe.subscriptions.retrieve(subscriptionId);

        if (!["active", "trialing"].includes(subscription.status)) {
          return res.status(200).json({ received: true });
        }

        const periodEnd =
          subscription.items.data[0]?.current_period_end;

        if (!periodEnd) {
          throw new Error("Subscription period end not found.");
        }

        const expiresAt = new Date(periodEnd * 1000);

        if (expiresAt <= new Date()) {
          return res.status(200).json({ received: true });
        }

        await activatePremium(vendorId, expiresAt);

        await transactions.updateOne(
          { _id: event.id },
          {
            $setOnInsert: {
              vendorId,
              plan: "premium",
              amount: session.amount_total,
              currency: session.currency,
              stripeSessionId: session.id,
              stripeSubscriptionId: subscriptionId,
              status: "completed",
              createdAt: new Date(),
            },
          },
          { upsert: true }
        );

        return res.status(200).json({
          success: true,
          received: true,
          message: "Premium subscription activated successfully.",
        });
      }

      if (session.mode === "payment") {
        await handleCustomerPaymentSuccess(
          session,
          transactions,
          orders
        );

        return res.status(200).json({
          success: true,
          received: true,
          message: "Customer payment processed successfully.",
        });
      }
    }

    if (event.type === "checkout.session.expired") {
      const session = event.data.object;

      if (session.mode === "payment") {
        await handleCustomerPaymentFailure(
          session.metadata,
          transactions,
          orders,
          "expired",
          session.id
        );
      }

      return res.status(200).json({ received: true });
    }

    if (event.type === "payment_intent.payment_failed") {
      const paymentIntent = event.data.object;

      await handleCustomerPaymentFailure(
        paymentIntent.metadata,
        transactions,
        orders,
        "failed"
      );

      return res.status(200).json({ received: true });
    }

    if (event.type === "checkout.session.async_payment_failed") {
      const session = event.data.object;

      await handleCustomerPaymentFailure(
        session.metadata,
        transactions,
        orders,
        "failed",
        session.id
      );

      return res.status(200).json({ received: true });
    }

    if (
      event.type === "customer.subscription.updated" ||
      event.type === "customer.subscription.deleted"
    ) {
      const subscription = event.data.object;

      const vendorId = await getSubscriptionVendorId(
        subscription,
        transactions
      );

      if (!vendorId) {
        throw new Error("Subscription vendor not found.");
      }

      const periodEnd =
        subscription.items.data[0]?.current_period_end;

      const expiresAt = periodEnd
        ? new Date(periodEnd * 1000)
        : null;

      const isActive = ["active", "trialing"].includes(
        subscription.status
      );

      const isStillWithinPeriod =
        expiresAt && expiresAt > new Date();

      if (
        event.type === "customer.subscription.updated" &&
        isActive &&
        isStillWithinPeriod
      ) {
        await activatePremium(vendorId, expiresAt);

        await updateTransactionStatus(
          transactions,
          subscription.id,
          "completed"
        );
      } else {
        await deactivatePremium(vendorId);

        await updateTransactionStatus(
          transactions,
          subscription.id,
          "cancelled"
        );
      }

      return res.status(200).json({
        success: true,
        received: true,
      });
    }

    return res.status(200).json({ received: true });
  } catch (error) {
    next(error);
  }
}
