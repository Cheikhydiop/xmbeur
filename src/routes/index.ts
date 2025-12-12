import { Express } from 'express';
import userRoutes from './userRoute';



export default function (app: Express) {
  app.use('/api/auth', userRoutes);
 
}


