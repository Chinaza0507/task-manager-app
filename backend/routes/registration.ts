import express, { Request, Response, Router } from 'express';
import bcrypt from 'bcrypt';
import prisma from '../db.js';

const router: Router = express.Router();

// 'User Registration' endpoint - AUTH
router.post('/auth/register', async (req: Request, res: Response): Promise<any> => {
  try {
    const { email, password, name } = (req.body ?? {}) as { email?: string; password?: string; name?: string };

    // Basic Validation: Check if they provided both fields
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // School Email Validation: Check if it ends with PAU's domain
    if (!normalizedEmail.endsWith('@pau.edu.ng')) {
      return res.status(403).json({ error: "Only school emails are allowed to register." });
    }

    if (password.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters long." });
    }

    // Check if the user already exists in the database
    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      return res.status(400).json({ error: "A user with this email already exists." });
    }

    // Hash the password safely (10 rounds of salt)
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // Save the new user to the database
    const newUser = await prisma.user.create({
      data: { email: normalizedEmail, name: name?.trim() || null, password_hash: passwordHash },
      select: { id: true, email: true, name: true, created_at: true },
    });

    // Return the new user details (never the hash)
    return res.status(201).json({
      message: "User registered successfully!",
      user: { user_id: newUser.id, email: newUser.email, name: newUser.name, created_at: newUser.created_at },
    });

  } catch (err: any) {
    console.error(err.message);
    return res.status(500).json({ error: 'Server Error' });
  }
});

export default router;
