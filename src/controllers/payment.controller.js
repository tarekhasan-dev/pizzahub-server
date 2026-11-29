
import { getStripe } from "../config/stripe.js";
import { getCollections } from "../config/db.js";
import { ApiError } from "../utils/ApiError.js";

const PREMIUM_PRICE = 2990;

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
