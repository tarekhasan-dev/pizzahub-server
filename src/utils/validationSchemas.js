
import Joi from "joi";

export const signupSchema = Joi.object({
  name: Joi.string().trim().min(2).max(50).required(),
  email: Joi.string().trim().email().required(),
  password: Joi.string()
    .min(6)
    .pattern(/[a-z]/)
    .pattern(/[A-Z]/)
    .required(),
  confirmPassword: Joi.string()
    .valid(Joi.ref("password"))
    .required(),
  role: Joi.string()
    .valid("customer", "vendor")
    .required(),
  businessName: Joi.when("role", {
    is: "vendor",
    then: Joi.string().trim().min(2).max(100).required(),
    otherwise: Joi.string().allow("").optional(),
  }),
  image: Joi.string().uri().allow("").optional(),
});

export const subscriptionSchema = Joi.object({
  plan: Joi.string()
    .valid("premium")
    .required(),
  billingCycle: Joi.string()
    .valid("yearly")
    .required(),
});

export const menuItemSchema = Joi.object({
  itemName: Joi.string().trim().min(2).max(100).required(),
  category: Joi.string().trim().required(),
  description: Joi.string().trim().min(10).max(2000).required(),
  price: Joi.number().positive().required(),
  location: Joi.string().trim().min(2).max(150).required(),
});

export const menuItemUpdateSchema = Joi.object({
  itemName: Joi.string().trim().min(2).max(100),
  category: Joi.string().trim(),
  description: Joi.string().trim().min(10).max(2000),
  price: Joi.number().positive(),
  location: Joi.string().trim().min(2).max(150),
}).min(1);

export const orderSchema = Joi.object({
  itemId: Joi.string().hex().length(24).required(),
  deliveryDate: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .required(),
  deliveryAddress: Joi.string().trim().min(5).max(300).required(),
  message: Joi.string().trim().max(1000).allow("").default(""),
});

export const bulkOrderSchema = Joi.object({
  items: Joi.array()
    .items(
      Joi.object({
        itemId: Joi.string().hex().length(24).required(),
        quantity: Joi.number().integer().min(1).max(10).required(),
      })
    )
    .min(1)
    .max(10)
    .unique("itemId")
    .required(),

  deliveryDate: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .required(),

  deliveryAddress: Joi.string().trim().min(5).max(300).required(),

  message: Joi.string().trim().max(1000).allow("").default(""),
});

export const customerCheckoutSchema = bulkOrderSchema.keys({
  paymentMethod: Joi.string()
    .valid("stripe", "cod", "bkash", "nagad")
    .required(),
});
