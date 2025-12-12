// src/middlewares/rateLimitMiddleware.ts
import { Request, Response, NextFunction } from 'express';

// Interface pour les informations de rate limiting
export interface RateLimitInfo {
  remaining: number;
  limit: number;
  resetTime: Date;
  windowMs: number;
}

// Stockage en mémoire pour les tentatives de login
const loginAttempts = new Map<string, {
  count: number;
  firstAttempt: Date;
  lastAttempt: Date;
}>();

/**
 * Nettoyer les anciennes entrées du Map
 */
function cleanupOldEntries(windowMs: number): void {
  const now = Date.now();
  for (const [key, attempt] of loginAttempts.entries()) {
    if (now - attempt.firstAttempt.getTime() > windowMs) {
      loginAttempts.delete(key);
    }
  }
}

/**
 * Extraire la clé unique pour le rate limiting
 */
function getRateLimitKey(req: Request): string {
  const { email } = req.body;
  const ip = req.clientIp || 'unknown';
  
  // Combiner email et IP pour une clé unique
  // Si pas d'email (cas d'inscription, etc.), utiliser seulement l'IP
  if (email) {
    return `login:${email}:${ip}`;
  }
  
  // Pour les autres routes sans email
  return `general:${req.path}:${ip}`;
}

/**
 * Ajouter les headers de rate limiting à la réponse
 */
function addRateLimitHeaders(
  res: Response, 
  remaining: number, 
  limit: number, 
  resetTime: Date
): void {
  res.setHeader('RateLimit-Limit', limit.toString());
  res.setHeader('RateLimit-Remaining', Math.max(0, remaining).toString());
  res.setHeader('RateLimit-Reset', Math.floor(resetTime.getTime() / 1000).toString());
}

/**
 * Obtenir les informations de rate limiting actuelles
 */
function getRateLimitInfo(
  key: string,
  windowMs: number,
  maxAttempts: number
): RateLimitInfo | null {
  const attempt = loginAttempts.get(key);
  
  if (!attempt) {
    const resetTime = new Date(Date.now() + windowMs);
    return {
      remaining: maxAttempts,
      limit: maxAttempts,
      resetTime,
      windowMs
    };
  }
  
  const now = Date.now();
  const timeSinceFirstAttempt = now - attempt.firstAttempt.getTime();
  
  // Si la fenêtre de temps est expirée, réinitialiser
  if (timeSinceFirstAttempt > windowMs) {
    const resetTime = new Date(Date.now() + windowMs);
    return {
      remaining: maxAttempts,
      limit: maxAttempts,
      resetTime,
      windowMs
    };
  }
  
  const remaining = Math.max(0, maxAttempts - attempt.count);
  const resetTime = new Date(attempt.firstAttempt.getTime() + windowMs);
  
  return {
    remaining,
    limit: maxAttempts,
    resetTime,
    windowMs
  };
}

/**
 * Générer un message d'avertissement pour les tentatives restantes
 */
function generateWarningMessage(rateLimitInfo: RateLimitInfo): string {
  const { remaining, limit, resetTime } = rateLimitInfo;
  
  if (remaining <= 0) {
    const resetInMinutes = Math.ceil((resetTime.getTime() - Date.now()) / (60 * 1000));
    return `❌ Compte temporairement bloqué. Réessayez dans ${resetInMinutes} minute${resetInMinutes > 1 ? 's' : ''}.`;
  }
  
  if (remaining === 1) {
    const resetInMinutes = Math.ceil((resetTime.getTime() - Date.now()) / (60 * 1000));
    return `⚠️ Dernière tentative ! Après cela, compte bloqué ${resetInMinutes} minute${resetInMinutes > 1 ? 's' : ''}.`;
  }
  
  if (remaining <= 3) {
    return `⚠️ Il reste ${remaining} tentatives.`;
  }
  
  return `Il vous reste ${remaining}/${limit} tentatives.`;
}

/**
 * Middleware de rate limiting pour l'authentification
 */
export const authRateLimiter = (req: Request, res: Response, next: NextFunction) => {
  try {
    const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
    const MAX_ATTEMPTS = 5;
    
    // Nettoyer les anciennes entrées périodiquement
    if (Math.random() < 0.1) { // 10% de chance de nettoyer
      cleanupOldEntries(WINDOW_MS);
    }
    
    const key = getRateLimitKey(req);
    const now = new Date();
    
    // Obtenir ou créer l'entrée
    let attempt = loginAttempts.get(key);
    
    if (!attempt) {
      // Première tentative
      attempt = {
        count: 1,
        firstAttempt: now,
        lastAttempt: now
      };
      loginAttempts.set(key, attempt);
    } else {
      // Vérifier si la fenêtre de temps est expirée
      const timeSinceFirstAttempt = now.getTime() - attempt.firstAttempt.getTime();
      
      if (timeSinceFirstAttempt > WINDOW_MS) {
        // Réinitialiser le compteur
        attempt.count = 1;
        attempt.firstAttempt = now;
        attempt.lastAttempt = now;
      } else {
        // Incrémenter le compteur
        attempt.count++;
        attempt.lastAttempt = now;
      }
      
      loginAttempts.set(key, attempt);
    }
    
    // Calculer les informations de rate limiting
    const rateLimitInfo = getRateLimitInfo(key, WINDOW_MS, MAX_ATTEMPTS);
    
    // Stocker dans la requête pour usage ultérieur
    if (rateLimitInfo) {
      (req as any).rateLimitInfo = rateLimitInfo;
      
      // Ajouter les headers
      addRateLimitHeaders(
        res,
        rateLimitInfo.remaining,
        rateLimitInfo.limit,
        rateLimitInfo.resetTime
      );
    }
    
    // Vérifier si le maximum est atteint
    if (attempt.count > MAX_ATTEMPTS) {
      const resetTime = new Date(attempt.firstAttempt.getTime() + WINDOW_MS);
      const retryAfter = Math.ceil((resetTime.getTime() - now.getTime()) / 1000);
      
      res.setHeader('Retry-After', retryAfter);
      
      return res.status(429).json({
        success: false,
        message: generateWarningMessage({
          remaining: 0,
          limit: MAX_ATTEMPTS,
          resetTime,
          windowMs: WINDOW_MS
        }),
        code: 'RATE_LIMIT_EXCEEDED',
        retryAfter,
        resetTime: resetTime.toISOString(),
        attempts: attempt.count
      });
    }
    
    next();
    
  } catch (error) {
    console.error('❌ Rate limiter error:', error);
    next(); // Continuer même en cas d'erreur
  }
};

/**
 * Middleware pour ajouter les infos de rate limiting aux réponses
 */
export const rateLimitInfoMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const originalJson = res.json;
  
  res.json = function(data: any) {
    // Ajouter les infos de rate limiting si disponibles
    const rateLimitInfo = (req as any).rateLimitInfo;
    
    if (rateLimitInfo && data && typeof data === 'object') {
      // S'assurer que data n'a pas déjà rateLimitInfo
      if (!data.rateLimitInfo) {
        data.rateLimitInfo = {
          remaining: rateLimitInfo.remaining,
          limit: rateLimitInfo.limit,
          resetTime: rateLimitInfo.resetTime.toISOString(),
          warning: generateWarningMessage(rateLimitInfo)
        };
      }
    }
    
    return originalJson.call(this, data);
  };
  
  next();
};

/**
 * Rate limiter plus permissif pour les routes générales
 */
export const generalRateLimiter = (windowMs: number = 60 * 1000, max: number = 60) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const key = `general:${req.path}:${req.clientIp || 'unknown'}`;
      const now = Date.now();
      const WINDOW_MS = windowMs;
      const MAX_ATTEMPTS = max;
      
      let attempt = loginAttempts.get(key);
      
      if (!attempt) {
        attempt = {
          count: 1,
          firstAttempt: new Date(now),
          lastAttempt: new Date(now)
        };
        loginAttempts.set(key, attempt);
      } else {
        const timeSinceFirstAttempt = now - attempt.firstAttempt.getTime();
        
        if (timeSinceFirstAttempt > WINDOW_MS) {
          attempt.count = 1;
          attempt.firstAttempt = new Date(now);
          attempt.lastAttempt = new Date(now);
        } else {
          attempt.count++;
          attempt.lastAttempt = new Date(now);
        }
        
        loginAttempts.set(key, attempt);
      }
      
      const rateLimitInfo = getRateLimitInfo(key, WINDOW_MS, MAX_ATTEMPTS);
      
      if (rateLimitInfo) {
        (req as any).rateLimitInfo = rateLimitInfo;
        addRateLimitHeaders(res, rateLimitInfo.remaining, rateLimitInfo.limit, rateLimitInfo.resetTime);
      }
      
      if (attempt.count > MAX_ATTEMPTS) {
        const resetTime = new Date(attempt.firstAttempt.getTime() + WINDOW_MS);
        const retryAfter = Math.ceil((resetTime.getTime() - now) / 1000);
        
        res.setHeader('Retry-After', retryAfter);
        
        return res.status(429).json({
          success: false,
          message: 'Trop de requêtes. Veuillez ralentir.',
          code: 'RATE_LIMIT_EXCEEDED',
          retryAfter,
          resetTime: resetTime.toISOString()
        });
      }
      
      next();
      
    } catch (error) {
      console.error('General rate limiter error:', error);
      next();
    }
  };
};

/**
 * Réinitialiser les tentatives pour une clé spécifique
 * Utile après une connexion réussie
 */
export function resetRateLimit(key: string): void {
  loginAttempts.delete(key);
}

/**
 * Obtenir les statistiques de rate limiting
 */
export function getRateLimitStats() {
  const now = Date.now();
  const stats = {
    totalKeys: loginAttempts.size,
    recentAttempts: 0,
    byPath: {} as Record<string, number>
  };
  
  // Compter les tentatives récentes (dernières 5 minutes)
  for (const [key, attempt] of loginAttempts.entries()) {
    if (now - attempt.lastAttempt.getTime() < 5 * 60 * 1000) {
      stats.recentAttempts++;
      
      // Extraire le chemin de la clé
      const match = key.match(/general:(.+?):/);
      if (match) {
        const path = match[1];
        stats.byPath[path] = (stats.byPath[path] || 0) + 1;
      }
    }
  }
  
  return stats;
}

/**
 * Middleware pour loguer les tentatives de rate limiting
 */
export const rateLimitLogger = (req: Request, res: Response, next: NextFunction) => {
  const startTime = Date.now();
  
  res.on('finish', () => {
    const rateLimitInfo = (req as any).rateLimitInfo;
    if (rateLimitInfo && rateLimitInfo.remaining < 3) {
      const duration = Date.now() - startTime;
      console.log(`🔔 Rate limiting warning: ${req.method} ${req.path} - ${rateLimitInfo.remaining} remaining - ${duration}ms`);
    }
  });
  
  next();
};

/**
 * Exporter les fonctions utilitaires
 */
export const RateLimitUtils = {
  generateWarningMessage,
  getRateLimitInfo: (req: Request) => (req as any).rateLimitInfo as RateLimitInfo | undefined,
  isRateLimited: (req: Request) => {
    const info = (req as any).rateLimitInfo as RateLimitInfo | undefined;
    return info ? info.remaining <= 0 : false;
  },
  getRemainingAttempts: (req: Request) => {
    const info = (req as any).rateLimitInfo as RateLimitInfo | undefined;
    return info ? info.remaining : null;
  }
};