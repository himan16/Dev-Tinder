// Exact origins (scheme + host + port) that may call this API, over both HTTP (app.js) and sockets (socket.js).
// Add new frontends here and both pick them up.
const ALLOWED_ORIGINS = [
    'http://localhost:5173',
    'http://15.134.202.131',
];

module.exports = ALLOWED_ORIGINS;
