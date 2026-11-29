
import Stripe from "stripe";

let stripeClient;

export function getStripe() {
  if (!stripeClient) {
    const secretKey = process.env.STRIPE_SECRET_KEY;

    if (!secretKey) {
      throw new Error("STRIPE_SECRET_KEY is missing in environment variables.");
    }

    stripeClient = new Stripe(secretKey);
  }

  return stripeClient;
}
