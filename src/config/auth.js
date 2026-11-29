
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { jwt } from "better-auth/plugins";

import { getDB, getMongoClient } from "./db.js";

export const auth = betterAuth({
  database: mongodbAdapter(getDB(), {
    client: getMongoClient(),
  }),

  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,

  trustedOrigins: [process.env.CLIENT_URL].filter(Boolean),

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 6,
    sendResetPassword: async ({ user, url }) => {
      console.log("Password Reset Requested For:", user.email);
      console.log("Password Reset URL:", url);
    },
  },

  user: {
    additionalFields: {
      role: {
        type: ["customer", "vendor", "admin"],
        required: false,
        defaultValue: "customer",
        input: true,
      },
      isBlocked: {
        type: "boolean",
        required: false,
        defaultValue: false,
        input: false,
      },
      businessName: {
        type: "string",
        required: false,
        input: true,
      },
      subscriptionPlan: {
        type: "string",
        required: false,
        defaultValue: "free",
        input: false,
      },
      subscriptionExpiresAt: {
        type: "date",
        required: false,
        input: false,
      },
    },
  },

  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const role = user.role || "customer";

          if (!["customer", "vendor"].includes(role)) {
            throw new APIError("FORBIDDEN", {
              message: "Invalid account role.",
            });
          }

          if (
            role === "vendor" &&
            (!user.businessName || !user.businessName.trim())
          ) {
            throw new APIError("BAD_REQUEST", {
              message: "Business Name is required for vendors.",
            });
          }

          const userData = {
            ...user,
            role,
          };

          if (role === "vendor") {
            userData.businessName = user.businessName.trim();
          } else {
            delete userData.businessName;
          }

          return {
            data: userData,
          };
        },
      },

      update: {
        before: async (data, ctx) => {
          if (!Object.hasOwn(data, "role")) {
            return {
              data,
            };
          }

          const currentUser = ctx.context.session?.user;

          if (!currentUser || currentUser.role !== "admin") {
            throw new APIError("FORBIDDEN", {
              message: "Only admins can change user roles.",
            });
          }

          if (!["customer", "vendor", "admin"].includes(data.role)) {
            throw new APIError("BAD_REQUEST", {
              message: "Invalid account role.",
            });
          }

          return {
            data,
          };
        },
      },
    },
  },

  plugins: [jwt()],

  socialProviders:
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          },
        }
      : {},
});
