const express = require('express');
const app = express();
const cors = require('cors');
const bodyParser = require('body-parser');
var cookieParser = require('cookie-parser');
const passport = require('passport');
const env = require('dotenv');
env.config();
const port = process.env.PORT;
const path = require('path');

// Middleware setup
app.use(cors({ origin: '*', credentials: true }));
app.use(cookieParser());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Set the view engine to hbs
app.set('view engine', 'hbs');

// Set the views directory
app.set('views', path.join(__dirname, 'app', 'controller', 'views'));



//static folder
app.use('/care-drug/public', express.static(path.join(__dirname, 'public')));



// Passport setup
require('./config/passport')(passport);
app.use(passport.initialize());

// Routes

const portalRouter = require('./route/website-router');
const userRouter = require('./route/auth-router');
const adminRouter = require('./route/admin-router')

app.use('/care-drug', adminRouter);
app.use('/care-drug', portalRouter);
app.use('/care-drug/auth', userRouter);


app.get('/care-drug', (req, res) => {
  res.send(`Health check successful`)
})

app.get('/care-drug/reset-password', (req, res) => {
  res.render('resetpass', { title: 'Reset Your Password' });
});





app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  // Construct the response
  const response = {
    status: 0,
    message: err.message || 'Internal Server Error',
    error: err.stack || {} // Include stack trace in the response
  };

  res.status(err.status || 500).json(response);

});


// server
app.listen(port, () => {
  console.log(`server running on port ${port}`);
});


