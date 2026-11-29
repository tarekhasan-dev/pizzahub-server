
export function verifyRole(...allowedRoles) {
  return (req, res, next) => {
    const user = req.currentUser;

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!allowedRoles.includes(user.role)) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to access this resource.",
      });
    }

    next();
  };
}
