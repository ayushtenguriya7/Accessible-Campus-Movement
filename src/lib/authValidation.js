import { z } from 'zod';

export const loginSchema = z.object({
  registrationNo: z
    .string({ message: 'Please enter registration number and password' })
    .trim()
    .min(1, 'Please enter registration number and password'),
  password: z
    .string({ message: 'Please enter registration number and password' })
    .min(1, 'Please enter registration number and password'),
});
