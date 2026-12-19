// The secret used to sign and verify login tokens. It lives in .env (JWT_SECRET_KEY), never in the code.
// This fails at startup when it is missing: signing with `undefined` would throw on every login, and a
// hardcoded fallback would silently make every token forgeable.
const JWT_SECRET_KEY = process.env.JWT_SECRET_KEY;

if (!JWT_SECRET_KEY) {
    throw new Error('JWT_SECRET_KEY is not set. Add it to your .env file.');
}

module.exports = JWT_SECRET_KEY;
