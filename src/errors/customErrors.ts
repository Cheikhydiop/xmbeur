// src/errors/customErrors.ts
import { RateLimitInfo } from '../utils/RateLimitInfo';

// Classe de base pour toutes les erreurs personnalisées
export class CustomError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean = true;
  public readonly code: string;

  constructor(
    message: string, 
    statusCode: number, 
    code: string = 'INTERNAL_ERROR'
  ) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    
    Object.setPrototypeOf(this, CustomError.prototype);
    Error.captureStackTrace(this, this.constructor);
  }

  toJSON() {
    return {
      success: false,
      name: this.name,
      message: this.message,
      code: this.code,
      statusCode: this.statusCode
    };
  }
}

// Erreur de limite de débit
export class RateLimitError extends CustomError {
  public readonly rateLimitInfo?: RateLimitInfo;

  constructor(
    message: string = 'Too many requests. Please try again later.',
    rateLimitInfo?: RateLimitInfo,
    code: string = 'RATE_LIMIT_EXCEEDED'
  ) {
    super(message, 429, code);
    this.rateLimitInfo = rateLimitInfo;
  }

  override toJSON() {
    const base = super.toJSON();
    
    return {
      ...base,
      ...(this.rateLimitInfo && {
        rateLimitInfo: {
          remaining: this.rateLimitInfo.remaining,
          limit: this.rateLimitInfo.limit,
          resetTime: this.rateLimitInfo.resetTime,
          retryAfter: Math.ceil((this.rateLimitInfo.resetTime.getTime() - Date.now()) / 1000)
        }
      })
    };
  }
}

// Autres erreurs personnalisées pour votre application
export class ValidationError extends CustomError {
  constructor(
    message: string = 'Validation failed',
    public readonly errors?: Record<string, string[]>
  ) {
    super(message, 400, 'VALIDATION_ERROR');
  }

  override toJSON() {
    const base = super.toJSON();
    return {
      ...base,
      ...(this.errors && { errors: this.errors })
    };
  }
}

export class AuthenticationError extends CustomError {
  constructor(message: string = 'Authentication required') {
    super(message, 401, 'AUTHENTICATION_ERROR');
  }
}

export class AuthorizationError extends CustomError {
  constructor(message: string = 'Insufficient permissions') {
    super(message, 403, 'AUTHORIZATION_ERROR');
  }
}

export class NotFoundError extends CustomError {
  constructor(message: string = 'Resource not found') {
    super(message, 404, 'NOT_FOUND');
  }
}

export class ConflictError extends CustomError {
  constructor(message: string = 'Resource already exists') {
    super(message, 409, 'CONFLICT');
  }
}

export class PaymentError extends CustomError {
  constructor(
    message: string = 'Payment processing failed',
    code: string = 'PAYMENT_ERROR'
  ) {
    super(message, 402, code);
  }
}

export class InsufficientFundsError extends CustomError {
  constructor(message: string = 'Insufficient funds') {
    super(message, 402, 'INSUFFICIENT_FUNDS');
  }
}

export class BetError extends CustomError {
  constructor(
    message: string = 'Bet operation failed',
    code: string = 'BET_ERROR'
  ) {
    super(message, 400, code);
  }
}

export class DatabaseError extends CustomError {
  constructor(message: string = 'Database operation failed') {
    super(message, 500, 'DATABASE_ERROR');
  }
}

// Exportez toutes les erreurs en un seul objet si nécessaire
export const Errors = {
  RateLimitError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  PaymentError,
  InsufficientFundsError,
  BetError,
  DatabaseError,
  CustomError
};