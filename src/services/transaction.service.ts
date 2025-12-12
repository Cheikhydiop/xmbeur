import { Service } from 'typedi';
import { PrismaClient, TransactionType, TransactionStatus } from '@prisma/client';
import { CreateTransactionDTOType, WithdrawalDTOType, ConfirmTransactionDTOType, ListTransactionsDTOType } from '../dto/transaction.dto';

@Service()
export class TransactionService {
  constructor(private prisma: PrismaClient) {}

  async createTransaction(userId: string, data: CreateTransactionDTOType) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { wallet: true },
    });

    if (!user || !user.wallet) {
      throw new Error('User or wallet not found');
    }

    if (data.type === 'WITHDRAWAL' && user.wallet.balance < data.amount) {
      throw new Error('Insufficient balance');
    }

    const transaction = await this.prisma.transaction.create({
      data: {
        type: data.type,
        amount: data.amount,
        userId,
        provider: data.provider,
        notes: data.notes,
      },
    });

    // Update wallet based on transaction type
    if (data.type === 'TOKEN_PURCHASE') {
      await this.prisma.wallet.update({
        where: { userId },
        data: { balance: { increment: data.amount } },
      });
    } else if (data.type === 'WITHDRAWAL') {
      await this.prisma.wallet.update({
        where: { userId },
        data: { balance: { decrement: data.amount } },
      });
    }

    return transaction;
  }

  async withdrawal(userId: string, data: WithdrawalDTOType) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { wallet: true },
    });

    if (!user || !user.wallet) {
      throw new Error('User or wallet not found');
    }

    if (user.wallet.balance < data.amount) {
      throw new Error('Insufficient balance');
    }

    const transaction = await this.prisma.transaction.create({
      data: {
        type: 'WITHDRAWAL',
        amount: data.amount,
        userId,
        provider: data.provider,
        notes: `Withdrawal to ${data.phoneNumber}`,
      },
    });

    // Update wallet
    await this.prisma.wallet.update({
      where: { userId },
      data: { balance: { decrement: data.amount } },
    });

    // TODO: Call payment provider API (Wave/Orange Money)

    return transaction;
  }

  async confirmTransaction(data: ConfirmTransactionDTOType) {
    const transaction = await this.prisma.transaction.findUnique({
      where: { id: data.transactionId },
    });

    if (!transaction) {
      throw new Error('Transaction not found');
    }

    const status = data.status === 'CONFIRMED' ? 'CONFIRMED' : 'FAILED';

    const updatedTransaction = await this.prisma.transaction.update({
      where: { id: data.transactionId },
      data: {
        status: status as TransactionStatus,
        externalRef: data.externalRef,
        processedAt: new Date(),
      },
    });

    // Reverse wallet update if failed
    if (status === 'FAILED') {
      if (transaction.type === 'WITHDRAWAL') {
        await this.prisma.wallet.update({
          where: { userId: transaction.userId },
          data: { balance: { increment: transaction.amount } },
        });
      } else if (transaction.type === 'TOKEN_PURCHASE') {
        await this.prisma.wallet.update({
          where: { userId: transaction.userId },
          data: { balance: { decrement: transaction.amount } },
        });
      }
    }

    return updatedTransaction;
  }

  async listTransactions(userId: string, data: ListTransactionsDTOType) {
    return await this.prisma.transaction.findMany({
      where: {
        userId,
        status: data.status,
        type: data.type as TransactionType,
      },
      take: data.limit,
      skip: data.offset,
      orderBy: { createdAt: 'desc' },
    });
  }

  async getTransactionById(transactionId: string) {
    const transaction = await this.prisma.transaction.findUnique({
      where: { id: transactionId },
      include: {
        user: { select: { id: true, name: true, email: true } },
        winnings: true,
        commissions: true,
      },
    });

    if (!transaction) {
      throw new Error('Transaction not found');
    }

    return transaction;
  }

  async getWalletBalance(userId: string) {
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId },
    });

    if (!wallet) {
      throw new Error('Wallet not found');
    }

    return wallet;
  }
}
