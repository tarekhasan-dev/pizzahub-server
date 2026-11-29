
import { ObjectId } from "mongodb";
import { getCollections } from "../config/db.js";

export async function checkBlocked(req, res, next) {
  try {
    const userId = req.user?.sub;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "User identity not found.",
      });
    }

    const { users } = await getCollections();

    const possibleIds = [{ _id: userId }, { id: userId }];

    if (ObjectId.isValid(userId) && userId.length === 24) {
      possibleIds.push({
        _id: new ObjectId(userId),
      });
    }

    const user = await users.findOne({
      $or: possibleIds,
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User account not found.",
      });
    }

    if (user.isBlocked === true) {
      return res.status(403).json({
        success: false,
        message: "Your account has been blocked.",
      });
    }

    req.currentUser = user;

    next();
  } catch (error) {
    next(error);
  }
}
