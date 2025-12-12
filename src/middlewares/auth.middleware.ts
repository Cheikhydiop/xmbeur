import { Request, Response, NextFunction } from 'express';
import { verify, JwtPayload } from 'jsonwebtoken';

export const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Missing authorization token',
      });
    }

    const decoded = verify(token, process.env.JWT_SECRET || 'your-secret-key') as JwtPayload;
    (req as any).user = decoded;
    next();
  } catch (error) {
    res.status(401).json({
      success: false,
      message: 'Invalid or expired token',
    });
  }
};

export const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Missing authorization token',
      });
    }

    const decoded = verify(token, process.env.JWT_SECRET || 'your-secret-key') as JwtPayload;
    (req as any).user = decoded;

    // Check if user is admin (you'll need to verify this from the database)
    // For now, we'll just pass the middleware
    if ((req as any).user.role !== 'ADMIN') {
      return res.status(403).json({
        success: false,
        message: 'Admin access required',
      });
    }

    next();
  } catch (error) {
    res.status(401).json({
      success: false,
      message: 'Invalid or expired token',
    });
  }
};

export const optional = (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (token) {
      const decoded = verify(token, process.env.JWT_SECRET || 'your-secret-key') as JwtPayload;
      (req as any).user = decoded;
    }
    next();
  } catch (error) {
    next();
  }
};
