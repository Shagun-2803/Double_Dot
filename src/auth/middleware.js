function requireAuthenticated(request, response, next) {
  if (!request.session?.adminId) {
    return response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Authentication is required." } });
  }
  next();
}

function requireActiveAdmin(db) {
  return async (request, response, next) => {
    if (!request.session?.adminId || request.session.role !== "admin") {
      return response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Authentication is required." } });
    }
    try {
      const result = await db.query("SELECT is_active FROM admins WHERE id = $1", [request.session.adminId]);
      if (!result.rows[0]?.is_active) {
        return request.session.destroy((error) => error
          ? next(error)
          : response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Authentication is required." } }));
      }
      return next();
    } catch (error) { return next(error); }
  };
}

module.exports = { requireAuthenticated, requireActiveAdmin };
