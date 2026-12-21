import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../config/db';
import { User } from '../models/User';

async function main() {
  const email = process.env.ADMIN_EMAIL || 'admin@krikbuzz.live';
  const password = process.env.ADMIN_PASSWORD || 'AdminSecure123!';
  const name = process.env.ADMIN_NAME || 'Krikbuzz Admin';

  await connectDB();
  const existing = await User.findOne({ email: email.toLowerCase() });
  const passwordHash = await bcrypt.hash(password, 12);

  if (existing) {
    existing.role = 'admin';
    existing.passwordHash = passwordHash;
    existing.name = name;
    await existing.save();
    console.log(`[Admin] Updated existing user ${email} to admin.`);
  } else {
    await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
      role: 'admin',
    });
    console.log(`[Admin] Created admin user ${email}.`);
  }

  await disconnectDB();
}

main().catch((err) => {
  console.error('Failed to create admin:', err);
  process.exit(1);
});
