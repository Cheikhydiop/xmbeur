import { Service } from 'typedi';
import { WebSocket as WS, Server as WebSocketServer } from 'ws';
import { Server, IncomingMessage } from 'http';
import  logger  from '../utils/Logger';
import jwt from 'jsonwebtoken';
import { JwtPayload } from '../types/JwtPayload';
import Config from '../config/Config';

// Types spécifiques à votre application de paris
export enum WebSocketMessageType {
  // Authentification et connexion
  CONNECTION_STATUS = 'CONNECTION_STATUS',
  AUTH_ERROR = 'AUTH_ERROR',
  
  // Combats en temps réel
  FIGHT_STATUS_UPDATE = 'FIGHT_STATUS_UPDATE',
  FIGHT_RESULT = 'FIGHT_RESULT',
  FIGHT_STARTED = 'FIGHT_STARTED',
  FIGHT_FINISHED = 'FIGHT_FINISHED',
  FIGHT_CANCELLED = 'FIGHT_CANCELLED',
  
  // Paris
  BET_CREATED = 'BET_CREATED',
  BET_ACCEPTED = 'BET_ACCEPTED',
  BET_CANCELLED = 'BET_CANCELLED',
  BET_WON = 'BET_WON',
  BET_LOST = 'BET_LOST',
  
  // Transactions
  TRANSACTION_CONFIRMED = 'TRANSACTION_CONFIRMED',
  TRANSACTION_FAILED = 'TRANSACTION_FAILED',
  WALLET_UPDATE = 'WALLET_UPDATE',
  
  // Notifications
  NOTIFICATION = 'NOTIFICATION',
  SYSTEM_ALERT = 'SYSTEM_ALERT',
  
  // Subscriptions
  SUBSCRIBE_FIGHT = 'SUBSCRIBE_FIGHT',
  UNSUBSCRIBE_FIGHT = 'UNSUBSCRIBE_FIGHT',
  SUBSCRIBE_BETS = 'SUBSCRIBE_BETS',
  UNSUBSCRIBE_BETS = 'UNSUBSCRIBE_BETS',
  
  // Ping/Pong pour garder la connexion active
  PING = 'PING',
  PONG = 'PONG'
}

// Payloads spécifiques
export interface FightUpdatePayload {
  fightId: string;
  status: 'SCHEDULED' | 'ONGOING' | 'FINISHED' | 'CANCELLED';
  data?: {
    round?: number;
    timeRemaining?: string;
    fighterAScore?: number;
    fighterBScore?: number;
    highlights?: string[];
  };
  timestamp: string;
}

export interface BetUpdatePayload {
  betId: string;
  fightId: string;
  userId: string;
  amount: number;
  chosenFighter: 'A' | 'B';
  status: 'PENDING' | 'ACCEPTED' | 'CANCELLED' | 'WON' | 'LOST';
  timestamp: string;
}

export interface TransactionUpdatePayload {
  transactionId: string;
  userId: string;
  type: 'TOKEN_PURCHASE' | 'WITHDRAWAL' | 'BET_WIN' | 'COMMISSION' | 'REFUND';
  amount: number;
  status: 'PENDING' | 'CONFIRMED' | 'FAILED';
  provider?: 'WAVE' | 'ORANGE_MONEY';
  timestamp: string;
}

export interface WalletUpdatePayload {
  userId: string;
  balance: number;
  lockedBalance: number;
  lastTransactionId?: string;
  timestamp: string;
}

export interface NotificationPayload {
  type: 'BET_ACCEPTED' | 'NEW_TAGGED_BET' | 'WIN_CREDITED' | 'FIGHT_FINISHED' | 'PAYMENT_CONFIRMED';
  title: string;
  message: string;
  data?: any;
  timestamp: string;
}

export interface SubscriptionPayload {
  fightId?: string;
  userId?: string;
  subscriptionType: 'fight' | 'user_bets' | 'user_wallet' | 'all';
}

const WS_ERROR_CODES = {
  INVALID_TOKEN: 4001,
  UNAUTHORIZED: 4002,
  FIGHT_NOT_FOUND: 4003,
  INVALID_SUBSCRIPTION: 4004,
  GENERIC_ERROR: 4000,
} as const;

interface UserConnection {
  socket: WS;
  userId: string;
  deviceType?: 'MOBILE' | 'DESKTOP' | 'TABLET' | 'UNKNOWN';
  ipAddress?: string;
  userAgent?: string;
  subscriptions: {
    fights: Set<string>; // IDs des combats suivis
    userBets: boolean; // Suivi des propres paris
    userWallet: boolean; // Suivi du portefeuille
  };
  lastActivity: number;
}

@Service({ global: true })
export class WebSocketService {
  private static instance: WebSocketService | null = null;
  private wss: WebSocketServer | null = null;
  private readonly userConnections: Map<string, UserConnection> = new Map(); // userId -> connection
  private readonly fightSubscriptions: Map<string, Set<string>> = new Map(); // fightId -> userIds
  private readonly pingInterval: NodeJS.Timeout;
  private readonly cleanupInterval: NodeJS.Timeout;
  private initialized = false;

  constructor() {
    if (WebSocketService.instance) {
      return WebSocketService.instance;
    }

    logger.info('Creating WebSocketService singleton instance for Better app');
    
    // Intervalle de ping pour garder les connexions actives
    this.pingInterval = setInterval(() => this.sendPings(), 25000);
    
    // Nettoyage des connexions inactives
    this.cleanupInterval = setInterval(() => this.cleanupInactiveConnections(), 30000);
    
    WebSocketService.instance = this;
  }

  public initialize(server: Server): void {
    if (this.initialized) {
      logger.info('WebSocket server already initialized');
      return;
    }

    if (!server) {
      throw new Error('Server instance is required for WebSocket initialization');
    }

    this.wss = new WebSocketServer({ 
      server,
      clientTracking: true,
      perMessageDeflate: {
        zlibDeflateOptions: {
          chunkSize: 1024,
          memLevel: 7,
          level: 3
        },
        zlibInflateOptions: {
          chunkSize: 10 * 1024
        },
        clientNoContextTakeover: true,
        serverNoContextTakeover: true,
        serverMaxWindowBits: 10,
        concurrencyLimit: 10,
        threshold: 1024
      }
    });
    
    this.wss.on('connection', this.handleConnection.bind(this));
    this.wss.on('error', (error) => {
      logger.error(`WebSocket server error: ${error.message}`);
    });
    
    this.initialized = true;
    logger.info('WebSocket server initialized for Better app');
  }

  public isInitialized(): boolean {
    return this.initialized;
  }

  public static getInstance(): WebSocketService {
    if (!WebSocketService.instance) {
      WebSocketService.instance = new WebSocketService();
    }
    return WebSocketService.instance;
  }

  public destroy(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
    }

    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }

    if (this.wss) {
      this.wss.close();
      this.wss = null;
    }

    this.userConnections.clear();
    this.fightSubscriptions.clear();
    this.initialized = false;
    WebSocketService.instance = null;
    
    logger.info('WebSocket service destroyed');
  }

  private handleConnection(ws: WS, req: IncomingMessage) {
    let userConnection: UserConnection | null = null;

    try {
      logger.info(`[WS] New connection attempt from ${req.socket.remoteAddress}`);
      const connectionInfo = this.extractConnectionInfo(req);

      if (!connectionInfo.isValid) {
        logger.error('[WS] Invalid connection - missing or invalid token');
        ws.close(WS_ERROR_CODES.INVALID_TOKEN, 'Invalid or missing authentication token');
        return;
      }

      const { userId, token } = connectionInfo;
      
      // Vérifier le token JWT
      const payload = jwt.verify(token, Config.jwt.secret) as JwtPayload;
      
      if (payload.id !== userId) {
        logger.error('[WS] Token user ID mismatch');
        ws.close(WS_ERROR_CODES.UNAUTHORIZED, 'Token user ID mismatch');
        return;
      }

      userConnection = {
        socket: ws,
        userId,
        deviceType: this.detectDeviceType(req.headers['user-agent']),
        ipAddress: req.socket.remoteAddress,
        userAgent: req.headers['user-agent'],
        subscriptions: {
          fights: new Set(),
          userBets: false,
          userWallet: false
        },
        lastActivity: Date.now()
      };

      // Gérer les connexions multiples (garder seulement la plus récente par défaut)
      this.manageUserConnection(userId, userConnection);

      // Configuration des handlers
      ws.on('message', (data) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleMessage(ws, message, userConnection!);
          userConnection!.lastActivity = Date.now();
        } catch (error) {
          logger.error(`[WS] Failed to parse message: ${error.message}`);
        }
      });

      ws.on('close', (code, reason) => {
        logger.info(`[WS] Connection closed for user ${userId} - Code: ${code}, Reason: ${reason}`);
        if (userConnection) {
          this.handleDisconnection(userConnection);
        }
      });

      ws.on('error', (error) => {
        logger.error(`[WS] Connection error for user ${userId}: ${error.message}`);
        if (userConnection) {
          this.handleDisconnection(userConnection);
        }
      });

      // Envoyer la confirmation de connexion
      const confirmationMessage = JSON.stringify({
        type: WebSocketMessageType.CONNECTION_STATUS,
        status: 'connected',
        userId,
        serverTime: new Date().toISOString(),
        message: 'Connected to Better WebSocket server'
      });
      
      ws.send(confirmationMessage);
      logger.info(`[WS] Connection established for user ${userId}`);
      
      // Envoyer un message de bienvenue après un court délai
      setTimeout(() => {
        if (ws.readyState === WS.OPEN) {
          const welcomeMessage = JSON.stringify({
            type: WebSocketMessageType.NOTIFICATION,
            payload: {
              type: 'SYSTEM',
              title: 'Bienvenue sur Better',
              message: 'Vous êtes maintenant connecté aux mises à jour en temps réel',
              timestamp: new Date().toISOString()
            } as NotificationPayload
          });
          ws.send(welcomeMessage);
        }
      }, 1000);

    } catch (error) {
      logger.error(`[WS] Connection error: ${error.message}`);
      if (userConnection) {
        this.handleDisconnection(userConnection);
      }
      ws.close(WS_ERROR_CODES.GENERIC_ERROR, 'Internal server error');
    }
  }

  private extractConnectionInfo(req: IncomingMessage): {
    isValid: boolean;
    userId?: string;
    token?: string;
  } {
    try {
      const url = req.url ? new URL(req.url, `ws://${req.headers.host}`) : null;
      
      if (!url) {
        // Vérifier les headers pour le token
        const authHeader = req.headers['authorization'];
        if (authHeader && authHeader.startsWith('Bearer ')) {
          const token = authHeader.substring(7);
          const payload = jwt.decode(token) as JwtPayload;
          
          if (payload && payload.id) {
            return {
              isValid: true,
              userId: payload.id,
              token
            };
          }
        }
        return { isValid: false };
      }

      const userId = url.searchParams.get('userId');
      const token = url.searchParams.get('token');

      if (!userId || !token) {
        return { isValid: false };
      }

      return {
        isValid: true,
        userId,
        token
      };
    } catch (error) {
      logger.error(`[WS] Error extracting connection info: ${error.message}`);
      return { isValid: false };
    }
  }

  private detectDeviceType(userAgent?: string): 'MOBILE' | 'DESKTOP' | 'TABLET' | 'UNKNOWN' {
    if (!userAgent) return 'UNKNOWN';
    
    const ua = userAgent.toLowerCase();
    
    if (/(tablet|ipad|playbook|silk|kindle)/i.test(ua)) {
      return 'TABLET';
    }

    if (/(mobile|android|iphone|ipod|blackberry|webos|windows phone)/i.test(ua)) {
      return 'MOBILE';
    }

    if (/(windows nt|macintosh|linux|x11)/i.test(ua)) {
      return 'DESKTOP';
    }

    return 'UNKNOWN';
  }

  private manageUserConnection(userId: string, newConnection: UserConnection): void {
    const existingConnection = this.userConnections.get(userId);
    
    if (existingConnection) {
      // Fermer l'ancienne connexion
      logger.info(`[WS] Closing existing connection for user ${userId}`);
      try {
        existingConnection.socket.close(1000, 'New connection established');
      } catch (error) {
        logger.error(`[WS] Error closing old connection: ${error.message}`);
      }
      
      // Transférer les subscriptions
      newConnection.subscriptions = existingConnection.subscriptions;
    }
    
    this.userConnections.set(userId, newConnection);
    logger.info(`[WS] User ${userId} connection registered`);
  }

  private handleDisconnection(connection: UserConnection): void {
    const { userId } = connection;
    
    // Ne supprimer que si c'est la connexion actuelle
    const currentConnection = this.userConnections.get(userId);
    if (currentConnection && currentConnection.socket === connection.socket) {
      this.userConnections.delete(userId);
      
      // Supprimer des subscriptions de combats
      for (const [fightId, userIds] of this.fightSubscriptions.entries()) {
        userIds.delete(userId);
        if (userIds.size === 0) {
          this.fightSubscriptions.delete(fightId);
        }
      }
      
      logger.info(`[WS] User ${userId} connection fully removed`);
    }
  }

  private handleMessage(ws: WS, message: any, connection: UserConnection): void {
    const { type, payload } = message;

    switch (type) {
      case WebSocketMessageType.SUBSCRIBE_FIGHT:
        this.handleSubscribeFight(ws, payload, connection);
        break;
      case WebSocketMessageType.UNSUBSCRIBE_FIGHT:
        this.handleUnsubscribeFight(ws, payload, connection);
        break;
      case WebSocketMessageType.SUBSCRIBE_BETS:
        this.handleSubscribeBets(ws, payload, connection);
        break;
      case WebSocketMessageType.UNSUBSCRIBE_BETS:
        this.handleUnsubscribeBets(ws, payload, connection);
        break;
      case WebSocketMessageType.PING:
        this.handlePing(ws, connection);
        break;
      default:
        logger.info(`[WS] Unhandled message type from user ${connection.userId}: ${type}`);
    }
  }

  private handleSubscribeFight(ws: WS, payload: any, connection: UserConnection): void {
    try {
      const { fightId } = payload;
      
      if (!fightId) {
        ws.send(JSON.stringify({
          type: WebSocketMessageType.AUTH_ERROR,
          message: 'Fight ID is required for subscription'
        }));
        return;
      }

      // Ajouter à la subscription
      connection.subscriptions.fights.add(fightId);
      
      // Mettre à jour la map des combats
      if (!this.fightSubscriptions.has(fightId)) {
        this.fightSubscriptions.set(fightId, new Set());
      }
      this.fightSubscriptions.get(fightId)!.add(connection.userId);

      ws.send(JSON.stringify({
        type: 'SUBSCRIPTION_CONFIRMED',
        subscriptionType: 'fight',
        fightId,
        timestamp: new Date().toISOString()
      }));

      logger.info(`[WS] User ${connection.userId} subscribed to fight ${fightId}`);

    } catch (error) {
      logger.error(`[WS] Failed to handle fight subscription: ${error.message}`);
      ws.send(JSON.stringify({
        type: WebSocketMessageType.AUTH_ERROR,
        message: 'Failed to subscribe to fight'
      }));
    }
  }

  private handleUnsubscribeFight(ws: WS, payload: any, connection: UserConnection): void {
    try {
      const { fightId } = payload;
      
      if (fightId) {
        // Désabonner d'un combat spécifique
        connection.subscriptions.fights.delete(fightId);
        
        const fightSubscribers = this.fightSubscriptions.get(fightId);
        if (fightSubscribers) {
          fightSubscribers.delete(connection.userId);
          if (fightSubscribers.size === 0) {
            this.fightSubscriptions.delete(fightId);
          }
        }
        
        logger.info(`[WS] User ${connection.userId} unsubscribed from fight ${fightId}`);
      } else {
        // Désabonner de tous les combats
        for (const fightId of connection.subscriptions.fights) {
          const fightSubscribers = this.fightSubscriptions.get(fightId);
          if (fightSubscribers) {
            fightSubscribers.delete(connection.userId);
            if (fightSubscribers.size === 0) {
              this.fightSubscriptions.delete(fightId);
            }
          }
        }
        connection.subscriptions.fights.clear();
        
        logger.info(`[WS] User ${connection.userId} unsubscribed from all fights`);
      }

      ws.send(JSON.stringify({
        type: 'UNSUBSCRIPTION_CONFIRMED',
        subscriptionType: 'fight',
        fightId: fightId || 'all',
        timestamp: new Date().toISOString()
      }));

    } catch (error) {
      logger.error(`[WS] Failed to handle fight unsubscription: ${error.message}`);
    }
  }

  private handleSubscribeBets(ws: WS, payload: any, connection: UserConnection): void {
    try {
      connection.subscriptions.userBets = true;
      
      ws.send(JSON.stringify({
        type: 'SUBSCRIPTION_CONFIRMED',
        subscriptionType: 'user_bets',
        timestamp: new Date().toISOString()
      }));

      logger.info(`[WS] User ${connection.userId} subscribed to their bets`);

    } catch (error) {
      logger.error(`[WS] Failed to handle bets subscription: ${error.message}`);
    }
  }

  private handleUnsubscribeBets(ws: WS, payload: any, connection: UserConnection): void {
    try {
      connection.subscriptions.userBets = false;
      
      ws.send(JSON.stringify({
        type: 'UNSUBSCRIPTION_CONFIRMED',
        subscriptionType: 'user_bets',
        timestamp: new Date().toISOString()
      }));

      logger.info(`[WS] User ${connection.userId} unsubscribed from their bets`);

    } catch (error) {
      logger.error(`[WS] Failed to handle bets unsubscription: ${error.message}`);
    }
  }

  private handlePing(ws: WS, connection: UserConnection): void {
    ws.send(JSON.stringify({
      type: WebSocketMessageType.PONG,
      timestamp: Date.now()
    }));
  }

  private sendPings(): void {
    const pingMessage = JSON.stringify({
      type: WebSocketMessageType.PING,
      timestamp: Date.now()
    });

    this.userConnections.forEach((connection) => {
      try {
        if (connection.socket.readyState === WS.OPEN) {
          connection.socket.send(pingMessage);
        }
      } catch (error) {
        logger.error(`[WS] Failed to send ping to user ${connection.userId}: ${error.message}`);
      }
    });
  }

  private cleanupInactiveConnections(): void {
    const now = Date.now();
    const inactivityThreshold = 5 * 60 * 1000; // 5 minutes

    this.userConnections.forEach((connection, userId) => {
      if (now - connection.lastActivity > inactivityThreshold) {
        logger.info(`[WS] Closing inactive connection for user ${userId}`);
        try {
          connection.socket.close(1000, 'Connection inactive');
        } catch (error) {
          logger.error(`[WS] Error closing inactive connection: ${error.message}`);
        }
        this.userConnections.delete(userId);
      }
    });
  }

  // ================ MÉTHODES DE BROADCAST PUBLIQUES ================

  public broadcastFightUpdate(fightId: string, update: FightUpdatePayload): void {
    const subscribers = this.fightSubscriptions.get(fightId);
    
    if (!subscribers || subscribers.size === 0) {
      logger.info(`[WS] No subscribers for fight ${fightId}`);
      return;
    }

    const message = JSON.stringify({
      type: WebSocketMessageType.FIGHT_STATUS_UPDATE,
      fightId,
      payload: update,
      timestamp: new Date().toISOString()
    });

    let successCount = 0;
    subscribers.forEach((userId) => {
      const connection = this.userConnections.get(userId);
      if (connection && connection.socket.readyState === WS.OPEN) {
        try {
          connection.socket.send(message);
          connection.lastActivity = Date.now();
          successCount++;
        } catch (error) {
          logger.error(`[WS] Failed to send fight update to user ${userId}: ${error.message}`);
        }
      }
    });

    logger.info(`[WS] Fight ${fightId} update sent to ${successCount}/${subscribers.size} subscribers`);
  }

  public broadcastBetUpdate(betUpdate: BetUpdatePayload): void {
    const userId = betUpdate.userId;
    const connection = this.userConnections.get(userId);
    
    if (connection && connection.subscriptions.userBets && connection.socket.readyState === WS.OPEN) {
      const message = JSON.stringify({
        type: this.getBetMessageType(betUpdate.status),
        payload: betUpdate,
        timestamp: new Date().toISOString()
      });
      
      try {
        connection.socket.send(message);
        connection.lastActivity = Date.now();
        logger.info(`[WS] Bet update sent to user ${userId}`);
      } catch (error) {
        logger.error(`[WS] Failed to send bet update to user ${userId}: ${error.message}`);
      }
    }
  }

  private getBetMessageType(status: string): WebSocketMessageType {
    switch (status) {
      case 'CREATED': return WebSocketMessageType.BET_CREATED;
      case 'ACCEPTED': return WebSocketMessageType.BET_ACCEPTED;
      case 'CANCELLED': return WebSocketMessageType.BET_CANCELLED;
      case 'WON': return WebSocketMessageType.BET_WON;
      case 'LOST': return WebSocketMessageType.BET_LOST;
      default: return WebSocketMessageType.BET_CREATED;
    }
  }

  public broadcastTransactionUpdate(transactionUpdate: TransactionUpdatePayload): void {
    const userId = transactionUpdate.userId;
    const connection = this.userConnections.get(userId);
    
    if (connection && connection.subscriptions.userWallet && connection.socket.readyState === WS.OPEN) {
      const message = JSON.stringify({
        type: transactionUpdate.status === 'CONFIRMED' 
          ? WebSocketMessageType.TRANSACTION_CONFIRMED 
          : WebSocketMessageType.TRANSACTION_FAILED,
        payload: transactionUpdate,
        timestamp: new Date().toISOString()
      });
      
      try {
        connection.socket.send(message);
        connection.lastActivity = Date.now();
        logger.info(`[WS] Transaction update sent to user ${userId}`);
      } catch (error) {
        logger.error(`[WS] Failed to send transaction update to user ${userId}: ${error.message}`);
      }
    }
  }

  public broadcastWalletUpdate(walletUpdate: WalletUpdatePayload): void {
    const userId = walletUpdate.userId;
    const connection = this.userConnections.get(userId);
    
    if (connection && connection.subscriptions.userWallet && connection.socket.readyState === WS.OPEN) {
      const message = JSON.stringify({
        type: WebSocketMessageType.WALLET_UPDATE,
        payload: walletUpdate,
        timestamp: new Date().toISOString()
      });
      
      try {
        connection.socket.send(message);
        connection.lastActivity = Date.now();
        logger.info(`[WS] Wallet update sent to user ${userId}`);
      } catch (error) {
        logger.error(`[WS] Failed to send wallet update to user ${userId}: ${error.message}`);
      }
    }
  }

  public broadcastNotification(notification: NotificationPayload, userId: string): void {
    const connection = this.userConnections.get(userId);
    
    if (connection && connection.socket.readyState === WS.OPEN) {
      const message = JSON.stringify({
        type: WebSocketMessageType.NOTIFICATION,
        payload: notification,
        timestamp: new Date().toISOString()
      });
      
      try {
        connection.socket.send(message);
        connection.lastActivity = Date.now();
        logger.info(`[WS] Notification sent to user ${userId}: ${notification.title}`);
      } catch (error) {
        logger.error(`[WS] Failed to send notification to user ${userId}: ${error.message}`);
      }
    }
  }

  public broadcastSystemAlert(alert: { title: string; message: string; severity: 'INFO' | 'WARNING' | 'CRITICAL' }): void {
    const message = JSON.stringify({
      type: WebSocketMessageType.SYSTEM_ALERT,
      payload: {
        ...alert,
        timestamp: new Date().toISOString()
      },
      timestamp: new Date().toISOString()
    });

    let successCount = 0;
    this.userConnections.forEach((connection) => {
      if (connection.socket.readyState === WS.OPEN) {
        try {
          connection.socket.send(message);
          connection.lastActivity = Date.now();
          successCount++;
        } catch (error) {
          logger.error(`[WS] Failed to send system alert to user ${connection.userId}: ${error.message}`);
        }
      }
    });

    logger.info(`[WS] System alert sent to ${successCount}/${this.userConnections.size} users`);
  }

  // ================ MÉTHODES DE STATISTIQUES ================

  public getConnectionStats(): {
    totalConnections: number;
    byDeviceType: Record<string, number>;
    fightSubscriptions: number;
  } {
    const byDeviceType: Record<string, number> = {};
    let fightSubscriptionCount = 0;

    this.userConnections.forEach((connection) => {
      const deviceType = connection.deviceType || 'UNKNOWN';
      byDeviceType[deviceType] = (byDeviceType[deviceType] || 0) + 1;
      fightSubscriptionCount += connection.subscriptions.fights.size;
    });

    return {
      totalConnections: this.userConnections.size,
      byDeviceType,
      fightSubscriptions: fightSubscriptionCount
    };
  }

  public getActiveFights(): string[] {
    return Array.from(this.fightSubscriptions.keys());
  }

  public getUsersSubscribedToFight(fightId: string): string[] {
    const subscribers = this.fightSubscriptions.get(fightId);
    return subscribers ? Array.from(subscribers) : [];
  }

  public isUserConnected(userId: string): boolean {
    const connection = this.userConnections.get(userId);
    return connection ? connection.socket.readyState === WS.OPEN : false;
  }

  public disconnectUser(userId: string, reason: string = 'Forced disconnect'): boolean {
    const connection = this.userConnections.get(userId);
    
    if (connection) {
      try {
        connection.socket.close(1000, reason);
        this.userConnections.delete(userId);
        logger.info(`[WS] User ${userId} forcibly disconnected: ${reason}`);
        return true;
      } catch (error) {
        logger.error(`[WS] Failed to disconnect user ${userId}: ${error.message}`);
        return false;
      }
    }
    
    return false;
  }
}