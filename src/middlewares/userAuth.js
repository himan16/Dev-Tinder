const jwt = require('jsonwebtoken');
const User = require('../models/user');
const JWT_SECRET_KEY = require('../configs/jwt');

const userAuth = async (req, res, next) => {
    console.log('Authorizing user ...');
    try{
        const {token} = req.cookies;
        if(!token){
            res.status(401).send({message: 'Unauthorized token not found'});
            return;
        }
        const { userId } = jwt.verify(token, JWT_SECRET_KEY);
        
        const user = await User.findById(userId)
        if(!user){
            res.status(401).send({message: 'Unauthorized User not found'});
            return;
        }
        req.user = user;
        next();
    }catch(err){
        res.status(401).send({message: 'Unauthorized', error: err.message});
    }

}

module.exports = userAuth;