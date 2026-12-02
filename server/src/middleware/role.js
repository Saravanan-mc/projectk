export function requireSuperAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'super_admin') {
    return res.status(403).json({
      error: 'Forbidden: Super Admin access required',
    });
  }
  next();
}

export function requireAnyAdmin(req, res, next) {
  if (!req.user || !['super_admin', 'normal_admin'].includes(req.user.role)) {
    return res.status(403).json({
      error: 'Forbidden: Admin access required',
    });
  }
  next();
}

export function requireStudent(req, res, next) {
  if (!req.user || req.user.role !== 'student') {
    return res.status(403).json({
      error: 'Forbidden: Student account required',
    });
  }
  next();
}
