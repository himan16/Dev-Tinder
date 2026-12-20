const express = require('express');
const connectToDatabase = require('./configs/database');
const cookieParser = require('cookie-parser');
const authRouter = require('./routes/authRouter');
const profileRouter = require('./routes/profileRouter');
const usersListRouter = require('./routes/usersListRouter');
const connectionRequestRouter = require('./routes/connectionRequestRouter');
const paymentRouter = require('./routes/paymentRouter');
const chatRouter = require('./routes/chatRouter');
const http = require('http');
const initializeSocket = require('./socket');
const allowedOrigins = require('./configs/allowedOrigins');

const app = express();

//A Set makes the per-request origin lookup cheap.
const ALLOWED_ORIGINS = new Set(allowedOrigins);

//Manual CORS middleware. Must be registered before the routes. It only allows the origins in configs/allowedOrigins.js to call this API.
//Access-Control-Allow-Credentials lets the browser send/receive cookies (needed for the JWT cookie), and requires an explicit origin (not '*').
app.use((req, res, next) => {
    const origin = req.headers.origin;
    const isAllowedOrigin = ALLOWED_ORIGINS.has(origin);

    if (isAllowedOrigin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Vary', 'Origin');
    }

    //Preflight request: the browser sends OPTIONS first (JSON bodies, PATCH/DELETE etc.). Answer it here and skip the routers.
    if (req.method === 'OPTIONS') {
        if (isAllowedOrigin) {
            res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
        }
        return res.sendStatus(204);
    }

    next();
});

//express.json() is a built in middleware function in express. It parses incoming requests with JSON payloads and is based on body-parser.
//cookieParser() is a middleware which parses cookies attached to the client request object. It populates the req.cookies object with the cookies sent by the client.
app.use(express.json(), cookieParser());

app.use('/', authRouter, profileRouter, usersListRouter, connectionRequestRouter, paymentRouter, chatRouter);

const server = http.createServer(app);
initializeSocket(server);

connectToDatabase().then((result) => {
    console.log('Connected to database successfully ...');
    server.listen(7777, () => {
        console.log('Server is listening on port 7777 ...');
    });
}).catch((err) => {
    console.log('Error connecting to database ...', err);
});