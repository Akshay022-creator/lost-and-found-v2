import type { SessionUser } from './lib/jwt.js';

export type AppEnv = {
  Variables: {
    user: SessionUser;
  };
};
