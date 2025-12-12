import { Router } from 'express';
import { Container } from 'typedi';
import { TransactionController } from '../controllers/transaction.controller';
import { CreateTransactionDTO, WithdrawalDTO, ListTransactionsDTO } from '../dto/transaction.dto';
import { validateRequest } from '../middlewares/validation.middleware';
import { requireAuth, requireAdmin } from '../middlewares/auth.middleware';

const router = Router();
const transactionController = Container.get(TransactionController);

// Create transaction
router.post('/', requireAuth, validateRequest(CreateTransactionDTO), (req, res, next) =>
  transactionController.createTransaction(req, res, next)
);

// Withdrawal
router.post('/withdrawal', requireAuth, validateRequest(WithdrawalDTO), (req, res, next) =>
  transactionController.withdrawal(req, res, next)
);

// Confirm transaction (admin only)
router.post('/:transactionId/confirm', requireAdmin, (req, res, next) =>
  transactionController.confirmTransaction(req, res, next)
);

// List transactions
router.get('/', requireAuth, validateRequest(ListTransactionsDTO), (req, res, next) =>
  transactionController.listTransactions(req, res, next)
);

// Get wallet balance
router.get('/wallet/balance', requireAuth, (req, res, next) =>
  transactionController.getWalletBalance(req, res, next)
);

// Get transaction by ID
router.get('/:transactionId', requireAuth, (req, res, next) =>
  transactionController.getTransactionById(req, res, next)
);

export default router;
