import express, { Request, Response, Router } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import prisma from '../db.js';
import { authenticateToken, AuthenticatedRequest } from '../middleware/authenticate.js';

const router: Router = express.Router();

// 'User Login' endpoint - AUTH
router.post('/auth/login', async (req: Request, res: Response): Promise<any> => {
  try {
    const { email, password } = (req.body ?? {}) as { email?: string; password?: string };

    // Validation: Check if fields are provided
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    // Check if the user exists
    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (!user || !user.password_hash) {
      return res.status(401).json({ error: "Invalid credentials." });
      // Error is vague so hackers don't know if the email or password was wrong
    }

    // Verify the password
    // bcrypt.compare takes the plain text password and compares it to the encrypted hash
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid credentials." });
    }

    // Ensure JWT Secret is defined in the environment
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      throw new Error("JWT_SECRET is not defined in the environment variables.");
    }

    // Create a JSON Web Token
    const token = jwt.sign(
      { user_id: user.id },
      jwtSecret,
      { expiresIn: '1h' } // Token expires in 1 hour for security
    );

    // Send the token back to the user
    return res.json({
      message: "Login successful!",
      token: token,
      user: { user_id: user.id, email: user.email, name: user.name },
    });

  } catch (err: any) {
    console.error(err.message);
    return res.status(500).json({ error: 'Server Error' });
  }
});

function publicUser(user: { id: number; email: string; name: string | null; created_at: Date }) {
  return { user_id: user.id, email: user.email, name: user.name, created_at: user.created_at };
}

// 'Who am I' endpoint - lets the frontend check that a stored token is still valid
router.get('/auth/me', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<any> => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.user_id } });
    if (!user) return res.status(404).json({ error: "User not found." });
    return res.json(publicUser(user));
  } catch (err: any) {
    console.error(err.message);
    return res.status(500).json({ error: 'Server Error' });
  }
});

// Update profile (display name)
router.patch('/auth/me', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<any> => {
  const { name } = (req.body ?? {}) as { name?: string };
  if (typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: "Name is required." });
  }
  try {
    const user = await prisma.user.update({
      where: { id: req.user!.user_id },
      data: { name: name.trim() },
    });
    return res.json(publicUser(user));
  } catch (err: any) {
    console.error(err.message);
    return res.status(500).json({ error: 'Server Error' });
  }
});

// Change password (needs the current one)
router.patch('/auth/password', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<any> => {
  const { current_password, new_password } = (req.body ?? {}) as {
    current_password?: string;
    new_password?: string;
  };
  if (!current_password || !new_password) {
    return res.status(400).json({ error: "Current and new password are required." });
  }
  if (new_password.length < 8) {
    return res.status(400).json({ error: "New password must be at least 8 characters long." });
  }
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.user_id } });
    if (!user || !user.password_hash || !(await bcrypt.compare(current_password, user.password_hash))) {
      return res.status(400).json({ error: "Current password is incorrect." });
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { password_hash: await bcrypt.hash(new_password, 10) },
    });
    return res.json({ message: "Password updated." });
  } catch (err: any) {
    console.error(err.message);
    return res.status(500).json({ error: 'Server Error' });
  }
});

// Delete account (and, through cascades, the user's lists, tasks and tags)
router.delete('/auth/me', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<any> => {
  try {
    await prisma.user.delete({ where: { id: req.user!.user_id } });
    return res.json({ message: "Account deleted." });
  } catch (err: any) {
    console.error(err.message);
    return res.status(500).json({ error: 'Server Error' });
  }
});

export default router;
