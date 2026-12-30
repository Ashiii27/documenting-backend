// Read all settings in one place, check them, and stop at once if something's wrong.
//
//   PORT=3000 DATABASE_URL=postgres://localhost/shop SESSION_SECRET=$(openssl rand -hex 32) node config.mjs
//   node --env-file=.env config.mjs

export function readConfig(env) {
  const problems = [];

  const text = (name, minLength = 1) => {
    const value = env[name] ?? '';
    if (value === '') problems.push(`${name} is missing`);
    else if (value.length < minLength) problems.push(`${name} is too short (at least ${minLength})`);
    return value;
  };
  const number = (name, fallback, min, max) => {
    const value = Number(env[name] || fallback);
    if (!Number.isInteger(value) || value < min || value > max) {
      problems.push(`${name} must be a whole number from ${min} to ${max}, not "${env[name]}"`);
    }
    return value;
  };
  const yesNo = (name, fallback) => {
    const value = env[name] || String(fallback);
    if (value !== 'true' && value !== 'false') problems.push(`${name} must be true or false, not "${value}"`);
    return value === 'true';
  };

  const config = {
    port: number('PORT', 3000, 1, 65535),
    debug: yesNo('DEBUG', false),
    databaseUrl: text('DATABASE_URL'),
    sessionSecret: text('SESSION_SECRET', 32),
  };
  if (problems.length > 0) throw new Error(`The settings are wrong:\n- ${problems.join('\n- ')}`);
  return Object.freeze(config);
}

if (import.meta.main) {
  try {
    const config = readConfig(process.env);
    console.log(`fine: port ${config.port}, debug ${config.debug}`);   // never print the secrets
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
