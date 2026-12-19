const { z } = require("zod");

const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(1024)
}).strict();

module.exports = { loginSchema };
