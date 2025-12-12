// src/utils/validators/userValidator.ts
import { Register, Login } from '../../interfaces/UserInterface';
import { ValidationError } from '../../errors/customErrors';

class UserValidator {
  static validateRegister(data: Register): Register {
    const errors: string[] = [];

    if (!data.name || data.name.trim().length < 2) {
      errors.push('Name must be at least 2 characters long');
    }

    if (!data.email || !this.isValidEmail(data.email)) {
      errors.push('Valid email is required');
    }

    if (!data.phone || !this.isValidPhone(data.phone)) {
      errors.push('Valid phone number is required');
    }

    if (!data.password || data.password.length < 8) {
      errors.push('Password must be at least 8 characters long');
    }

    if (errors.length > 0) {
      throw new ValidationError('Validation failed', errors);
    }

    return {
      name: data.name.trim(),
      email: data.email.toLowerCase().trim(),
      phone: data.phone.trim(),
      password: data.password
    };
  }

  static validateLogin(data: Login): Login {
    const errors: string[] = [];

    if (!data.email || !this.isValidEmail(data.email)) {
      errors.push('Valid email is required');
    }

    if (!data.password) {
      errors.push('Password is required');
    }

    if (errors.length > 0) {
      throw new ValidationError('Validation failed', errors);
    }

    return {
      email: data.email.toLowerCase().trim(),
      password: data.password
    };
  }

  private static isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  private static isValidPhone(phone: string): boolean {
    // Adjust regex based on your phone format requirements
    const phoneRegex = /^[+]?[\d\s-()]{10,}$/;
    return phoneRegex.test(phone);
  }
}

export default UserValidator;